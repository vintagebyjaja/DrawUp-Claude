using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Reflection;
using System.Text.Json;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Microsoft.Win32;

namespace CityHall;

[Transaction(TransactionMode.Manual)]
public sealed class Build : IExternalCommand
{
    public Result Execute(ExternalCommandData commandData, ref string message, ElementSet elements)
    {
        var doc = commandData.Application.ActiveUIDocument?.Document;
        if (doc is null || doc.IsFamilyDocument ||
            new FilteredElementCollector(doc).OfClass(typeof(Wall)).Any() ||
            new FilteredElementCollector(doc).OfClass(typeof(Floor)).Any())
        {
            message = "Open a new architectural project before building City Hall.";
            return Result.Failed;
        }
        var save = new SaveFileDialog { FileName = "City Hall - Existing Field Verification.rvt",
            Filter = "Revit project (*.rvt)|*.rvt", OverwritePrompt = true };
        if (save.ShowDialog() != true) return Result.Cancelled;
        try
        {
            using var data = Assembly.GetExecutingAssembly().GetManifestResourceStream("CityHall.geometry.json")!;
            var geometry = JsonSerializer.Deserialize<Geometry>(data,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
            using var tx = new Transaction(doc, "Generate City Hall existing conditions");
            tx.Start();
            new Model(doc, geometry).Build();
            if (tx.Commit() != TransactionStatus.Committed)
                throw new InvalidOperationException("Revit did not commit the model.");
            doc.SaveAs(save.FileName, new SaveAsOptions { OverwriteExistingFile = true });
            return Result.Succeeded;
        }
        catch (Exception ex) { message = ex.ToString(); return Result.Failed; }
    }
}

internal sealed record Geometry(WallInfo[] Core, double[][][] Shafts, double[][][] Stairs, PlanInfo[] Plans);
internal sealed record WallInfo(double[] A, double[] B, double Width);
internal sealed record PlanInfo(int Number, WallInfo[] Walls, double[][][] Furniture);

internal sealed class Model(Document doc, Geometry data)
{
    private readonly Dictionary<double, WallType> widths = new();
    private Phase existing = null!;
    private Phase future = null!;
    private FloorType floorType = null!;
    private ElementId? projectDatumLevelType;
    private static readonly double[][] perimeter = [[0,0],[1824,0],[1824,1056],[0,1056]];

    private IEnumerable<T> All<T>() where T : Element =>
        new FilteredElementCollector(doc).OfClass(typeof(T)).Cast<T>();
    private static XYZ Pt(double[] p, double z) => new(p[0]/12, p[1]/12, z);

    public void Build()
    {
        var phases = doc.Phases.Cast<Phase>().ToArray();
        existing = phases.First(p => p.Name == "Existing");
        future = phases.First(p => p.Name == "New Construction");
        floorType = All<FloorType>().First(t => !t.IsFoundationSlab && t.GetCompoundStructure() is not null);
        var floor = All<ViewFamilyType>().First(t => t.ViewFamily == ViewFamily.FloorPlan);
        var rcp = All<ViewFamilyType>().First(t => t.ViewFamily == ViewFamily.CeilingPlan);
        var roofType = All<RoofType>().First(t => t.GetCompoundStructure() is not null);
        for (int n = 1; n <= 17; n++)
        {
            var id = $"LEVEL {n:00}";
            var z = n == 1 ? 0 : 15 + 9*(n-2);
            var level = GetOrCreateLevel(id, z);
            var height = n == 1 ? 15 : 9;
            var source = data.Plans.FirstOrDefault(p => p.Number == n);
            AddSlab(level, n);
            foreach (var wall in data.Core) AddWall(level, wall, height, "Base DXF core. Repeated vertically for field verification.");
            if (source is not null)
                foreach (var wall in source.Walls) AddWall(level, wall, height,
                    $"Level {n:00} source DWG. Wall axis inferred from CAD faces.");
            for (int e = 0; e < perimeter.Length; e++)
                AddWall(level, new WallInfo(perimeter[e], perimeter[(e+1)%perimeter.Length], 8),
                    height, "Typical tower perimeter reference. Verify façade and podium dimensions.");
            AddPlan(floor, level, id, "FLOOR PLAN", $"A1-{n:00}", existing);
            AddPlan(rcp, level, id, "REFLECTED CEILING PLAN", $"A2-{n:00}", existing);
            var furniture = AddPlan(floor, level, id, "FURNITURE PLAN", $"A3-{n:00}", existing);
            if (source is not null)
                foreach (var pair in source.Furniture)
                    if (Pt(pair[0], z).DistanceTo(Pt(pair[1], z)) > doc.Application.ShortCurveTolerance)
                        doc.Create.NewDetailCurve(furniture, Line.CreateBound(Pt(pair[0], z), Pt(pair[1], z)));
            AddPlan(floor, level, id, "FINISH PLAN", $"A4-{n:00}", existing);
            AddPlan(floor, level, id, "DEMOLITION PLAN", $"AD-{n:00}", future);
        }
        var roof = GetOrCreateLevel("ROOF", 159);
        var outline = new CurveArray();
        foreach (var edge in Loop(perimeter, roof.ProjectElevation)) outline.Append(edge);
        var mapping = new ModelCurveArray();
        var cap = doc.Create.NewFootPrintRoof(outline, roof, roofType, out mapping);
        foreach (ModelCurve edge in mapping) cap.set_DefinesSlope(edge, false);
        AsExisting(cap, "Provisional flat roof and parapet support. Verify in field.");
        for (int e = 0; e < perimeter.Length; e++)
            AddWall(roof, new WallInfo(perimeter[e], perimeter[(e+1)%perimeter.Length], 8), 3,
                "Provisional 3 ft parapet. Verify height and profile.");
        AddPlan(floor, roof, "ROOF", "PLAN", "A1-RF", existing);

        var threeD = View3D.CreateIsometric(doc, All<ViewFamilyType>().First(t =>
            t.ViewFamily == ViewFamily.ThreeDimensional).Id);
        Configure(threeD, "CITY HALL 3D - EXISTING", existing);
        var sx = XYZ.BasisX;
        var sy = XYZ.BasisY;
        Cut("LONGITUDINAL SECTION - EXISTING", "A6-01", new XYZ(76,44,0), sy, 90, 58);
        Cut("TRANSVERSE SECTION - EXISTING", "A6-02", new XYZ(76,44,0), sx, 60, 90);
        Cut("NORTH ELEVATION - EXISTING", "A5-01", new XYZ(76,102,0), -sy, 95, 115);
        Cut("SOUTH ELEVATION - EXISTING", "A5-02", new XYZ(76,-14,0), sy, 95, 115);
        Cut("EAST ELEVATION - EXISTING", "A5-03", new XYZ(166,44,0), -sx, 65, 175);
        Cut("WEST ELEVATION - EXISTING", "A5-04", new XYZ(-14,44,0), sx, 65, 175);
    }

    private Level GetOrCreateLevel(string requestedName, double elevation)
    {
        var levels = All<Level>().ToDictionary(level => level.Name, StringComparer.OrdinalIgnoreCase);
        var name = requestedName;
        for (int suffix = 0; levels.TryGetValue(name, out var level); suffix++)
        {
            if (Math.Abs(level.ProjectElevation - elevation) < 1e-6) return UseProjectDatum(level);
            name = suffix == 0 ? $"CITY HALL - {requestedName}" : $"CITY HALL - {requestedName} ({suffix + 1})";
        }
        var created = Level.Create(doc, elevation);
        if (!string.Equals(created.Name, name, StringComparison.OrdinalIgnoreCase)) created.Name = name;
        return UseProjectDatum(created);
    }

    private Level UseProjectDatum(Level level)
    {
        var type = (LevelType)doc.GetElement(level.GetTypeId());
        var basis = type.get_Parameter(BuiltInParameter.LEVEL_RELATIVE_BASE_TYPE);
        const int projectBasePoint = 0;
        if (basis.AsInteger() == projectBasePoint) return level;
        if (projectDatumLevelType is null)
        {
            var name = "City Hall - Project Datum";
            int index = 1;
            while (All<LevelType>().Any(candidate => candidate.Name.Equals(name, StringComparison.OrdinalIgnoreCase)))
                name = $"City Hall - Project Datum ({++index})";
            var copy = (LevelType)type.Duplicate(name);
            copy.get_Parameter(BuiltInParameter.LEVEL_RELATIVE_BASE_TYPE).Set(projectBasePoint);
            projectDatumLevelType = copy.Id;
        }
        level.ChangeTypeId(projectDatumLevelType);
        return level;
    }

    private void AsExisting(Element element, string note)
    {
        if (element.ArePhasesModifiable()) element.CreatedPhaseId = existing.Id;
        element.get_Parameter(BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS)?.Set(note);
    }

    private void AddWall(Level level, WallInfo input, double height, string note)
    {
        if (!widths.TryGetValue(input.Width, out var type))
        {
            var original = All<WallType>().First(t => t.Kind == WallKind.Basic);
            type = (WallType)original.Duplicate($"City Hall - {input.Width:0.###} in Generic");
            using var structure = type.GetCompoundStructure();
            var end = structure.EndCap;
            var wrapping = structure.OpeningWrapping;
            structure.SetLayers(new[] { new CompoundStructureLayer(input.Width/12,
                MaterialFunctionAssignment.Structure, ElementId.InvalidElementId) });
            if (structure.EndCap != end) structure.EndCap = end;
            if (structure.OpeningWrapping != wrapping) structure.OpeningWrapping = wrapping;
            type.SetCompoundStructure(structure);
            widths.Add(input.Width, type);
        }
        var axis = Line.CreateBound(Pt(input.A,level.ProjectElevation),Pt(input.B,level.ProjectElevation));
        var wall = Wall.Create(doc, axis, type.Id, level.Id, height,0,false,false);
        WallUtils.DisallowWallJoinAtEnd(wall,0);
        WallUtils.DisallowWallJoinAtEnd(wall,1);
        AsExisting(wall,note);
    }

    private static CurveLoop Loop(double[][] points, double z)
    {
        var loop = new CurveLoop();
        for (int i=0;i<points.Length;i++)
            loop.Append(Line.CreateBound(Pt(points[i],z),Pt(points[(i+1)%points.Length],z)));
        return loop;
    }

    private void AddSlab(Level level, int n)
    {
        var loops = new List<CurveLoop> { Loop(perimeter,level.ProjectElevation) };
        foreach (var hole in n == 1 ? data.Shafts : data.Shafts.Concat(data.Stairs))
        {
            var a = hole[0];
            var b = hole[1];
            loops.Add(Loop([a,[a[0],b[1]],b,[b[0],a[1]]],level.ProjectElevation));
        }
        var slab = Floor.Create(doc, loops, floorType.Id, level.Id);
        AsExisting(slab,"Provisional slab assembly. Elevator/stair voids based on plan symbol extents. Verify openings.");
    }

    private ViewPlan AddPlan(ViewFamilyType type, Level level, string prefix,
        string kind, string number, Phase phase)
    {
        var view = ViewPlan.Create(doc,type.Id,level.Id);
        var name = $"{prefix} {kind} - {(phase.Id == existing.Id ? "EXISTING" : "DEMOLITION")}";
        if (kind == "DEMOLITION PLAN") name = $"{prefix} DEMOLITION PLAN";
        Configure(view,name,phase);
        Sheet(view,number,name);
        return view;
    }

    private void Configure(View view, string name, Phase phase)
    {
        view.Name = name;
        view.ViewTemplateId = ElementId.InvalidElementId;
        view.get_Parameter(BuiltInParameter.VIEW_PHASE)?.Set(phase.Id);
        var filterName = phase.Id == existing.Id ? "Show Complete" : "Show Previous + Demo";
        var filter = All<PhaseFilter>().FirstOrDefault(p=>p.Name==filterName);
        if (filter is not null) view.get_Parameter(BuiltInParameter.VIEW_PHASE_FILTER)?.Set(filter.Id);
        if (view is not View3D) view.Scale = 96;
    }

    private void Sheet(View view, string number, string name)
    {
        var sheet = ViewSheet.Create(doc,ElementId.InvalidElementId);
        sheet.SheetNumber = number;
        sheet.Name = name;
        Viewport.Create(doc,sheet.Id,view.Id,new XYZ(1.25,.8,0));
    }

    private void Cut(string name, string number, XYZ origin, XYZ direction, double halfWidth, double depth)
    {
        var t = Transform.Identity;
        t.Origin = origin;
        t.BasisX = XYZ.BasisZ.CrossProduct(direction);
        t.BasisY = XYZ.BasisZ;
        t.BasisZ = direction;
        var box = new BoundingBoxXYZ { Transform=t,Min=new XYZ(-halfWidth,-5,0),
            Max=new XYZ(halfWidth,170,depth) };
        var type = All<ViewFamilyType>().First(v=>v.ViewFamily==ViewFamily.Section);
        var view = ViewSection.CreateSection(doc,type.Id,box);
        Configure(view,name,existing);
        Sheet(view,number,name);
    }
}
