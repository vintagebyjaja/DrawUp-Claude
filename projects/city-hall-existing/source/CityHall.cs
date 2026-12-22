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

internal sealed record Geometry(WallInfo[] Core, double[][][] Shafts, double[][][] Stairs, PlanInfo[] Plans, WindowBay[] Windows,
    double[][][] FrontColumns, double[][][] GroundFloorColumns);
internal sealed record WallInfo(double[] A, double[] B, double Width);
internal sealed record PlanInfo(int Number, WallInfo[] Walls, WallInfo[] PerimeterPartitions, WallInfo[] RecoveredWalls);
internal sealed record WindowBay(int Side, double Start, double End);

internal sealed class Model(Document doc, Geometry data)
{
    private readonly Dictionary<double, WallType> widths = new();
    private Phase existing = null!;
    private Phase future = null!;
    private FloorType floorType = null!;
    private ElementId? projectDatumLevelType;
    private WallType? glazingType;
    private readonly Dictionary<(string, ElementId), WallType> finishTypes = new();
    private const string PhotoBasis = "Photo-based exterior interpretation. Dimensions and finishes for field verification.";
    private const double EntryElevation = 4;
    private const int EntryRisers = 8;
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
        var ground = GetOrCreateLevel("LEVEL 00 - GROUND", 0);
        AddEntrySite(ground);
        var sitePlan = AddPlan(floor, ground, "LEVEL 00", "SITE PLAN", "A0-00", existing);
        using (var range = sitePlan.GetViewRange())
        {
            range.SetLevelId(PlanViewPlane.TopClipPlane, ground.Id);
            range.SetOffset(PlanViewPlane.TopClipPlane, EntryElevation + .5);
            range.SetLevelId(PlanViewPlane.CutPlane, ground.Id);
            range.SetOffset(PlanViewPlane.CutPlane, EntryElevation + .25);
            sitePlan.SetViewRange(range);
        }
        var typical = data.Plans.Single(p => p.Number == 12);
        double z = EntryElevation;
        for (int n = 1; n <= 17; n++)
        {
            var id = $"LEVEL {n:00}";
            var level = GetOrCreateLevel(id, z);
            var height = n == 1 ? 15 : n <= 4 ? 12 : 9;
            var source = n is >= 2 and <= 12 ? typical : data.Plans.FirstOrDefault(p => p.Number == n);
            AddSlab(level, n);
            foreach (var wall in data.Core) AddWall(level, wall, height, "Base DXF core. Repeated vertically for field verification.");
            if (source is not null)
            {
                foreach (var wall in source.Walls) AddWall(level, wall, height,
                    $"Level {source.Number:00} source DWG. Wall axis inferred from CAD faces." + CopyNote(n));
                foreach (var wall in source.PerimeterPartitions) AddWall(level, wall, height,
                    $"Level {source.Number:00} existing plan PDF. Registered trace with nominal 5 in thickness." + CopyNote(n));
                foreach (var wall in source.RecoveredWalls) AddWall(level,wall,height,
                    $"Level {n:00} DWG recheck. Single CAD wall edge modeled with nominal 5 in thickness.");
            }
            if (n == 1)
                foreach (var rect in data.GroundFloorColumns)
                    AddColumnPier(level,rect,height,"Base DXF typical core column location. Verify at Level 01.");
            if (n <= 4)
                AddPodium(level, n, height);
            else
                AddFacade(level, height);
            AddPlan(floor, level, id, "FLOOR PLAN", $"A1-{n:00}", existing);
            AddPlan(rcp, level, id, "REFLECTED CEILING PLAN", $"A2-{n:00}", existing);
            AddPlan(floor, level, id, "FINISH PLAN", $"A4-{n:00}", existing);
            AddPlan(floor, level, id, "DEMOLITION PLAN", $"AD-{n:00}", future);
            z += height;
        }
        var roof = GetOrCreateLevel("ROOF", z);
        var outline = new CurveArray();
        foreach (var edge in Loop(perimeter, roof.ProjectElevation)) outline.Append(edge);
        var mapping = new ModelCurveArray();
        var cap = doc.Create.NewFootPrintRoof(outline, roof, roofType, out mapping);
        foreach (ModelCurve edge in mapping) cap.set_DefinesSlope(edge, false);
        AsExisting(cap, "Provisional flat roof and parapet support. Verify in field.");
        for (int e = 0; e < perimeter.Length; e++)
            AddWall(roof, new WallInfo(perimeter[e], perimeter[(e+1)%perimeter.Length], 8), 3,
                "Provisional 3 ft parapet. Verify height and profile.");
        AddBand(roof, 30, 0.75, 1.2, "Pale concrete");
        AddBand(roof, 20, 0.35, 0.45, "Dark stone");
        AddPlan(floor, roof, "ROOF", "PLAN", "A1-RF", existing);

        var threeD = View3D.CreateIsometric(doc, All<ViewFamilyType>().First(t =>
            t.ViewFamily == ViewFamily.ThreeDimensional).Id);
        Configure(threeD, "CITY HALL 3D - EXISTING", existing);
        var sx = XYZ.BasisX;
        var sy = XYZ.BasisY;
        Cut("LONGITUDINAL SECTION - EXISTING", "A6-01", new XYZ(76,44,0), sy, 90, 58);
        Cut("TRANSVERSE SECTION - EXISTING", "A6-02", new XYZ(-34,44,0), sx, 65, 200);
        Cut("NORTH ELEVATION - EXISTING", "A5-01", new XYZ(64,110,0), -sy, 105, 130);
        Cut("SOUTH ELEVATION - EXISTING", "A5-02", new XYZ(64,-22,0), sy, 105, 130);
        Cut("EAST ELEVATION - EXISTING", "A5-03", new XYZ(166,44,0), -sx, 65, 175);
        Cut("WEST ELEVATION - EXISTING", "A5-04", new XYZ(-36,44,0), sx, 65, 200);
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

    private void AddEntrySite(Level ground)
    {
        const string note = "Photo-based entry approach. Field verify grade, stair dimensions and accessibility.";
        // The site is limited to the arrival edge of the building.
        AddSiteSlab(ground,-360,0,-180,1236,0,note + " Ground paving.");
        AddSiteSlab(ground,-96,0,168,888,EntryElevation,note + " Entry landing.");
        for (int step = 1; step < EntryRisers; step++)
        {
            var end = -96 - (EntryRisers-1-step)*12;
            AddSiteSlab(ground,end-12,end,168,888,step*EntryElevation/EntryRisers,
                note + $" Tread {step}.");
        }
        for (int side = 0; side < perimeter.Length; side++)
            AddWall(ground,new WallInfo(perimeter[side],perimeter[(side+1)%perimeter.Length],12),
                EntryElevation,note + " Plinth below Level 01.",finish:"Dark stone");
    }

    private void AddSiteSlab(Level level, double x0, double x1, double y0, double y1,
        double height, string note)
    {
        var footprint = Loop([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],level.ProjectElevation);
        var slab = Floor.Create(doc,new List<CurveLoop> { footprint },floorType.Id,level.Id);
        slab.get_Parameter(BuiltInParameter.FLOOR_HEIGHTABOVELEVEL_PARAM).Set(height);
        AsExisting(slab,note);
    }

    private static string CopyNote(int target) => target is >= 2 and <= 11
        ? " Copied as a provisional Level 12 layout for field verification." : "";

    private void AddColumnPier(Level level, double[][] box, double height, string note,
        string? finish = null)
    {
        var a = box[0];
        var b = box[1];
        var y = (a[1]+b[1])/2;
        AddWall(level,new WallInfo([a[0],y],[b[0],y],b[1]-a[1]),height,note,finish:finish);
    }

    private void AddPodium(Level level, int number, double height)
    {
        for (int side = 0; side < perimeter.Length; side++)
        {
            var a = perimeter[side];
            var b = perimeter[(side+1)%perimeter.Length];
            if (number == 1 && side == 3)
            {
                AddWall(level, new WallInfo([0,0],[0,300],12), height, PhotoBasis, finish:"Dark stone");
                AddWall(level, new WallInfo([0,756],[0,1056],12), height, PhotoBasis, finish:"Dark stone");
                AddWall(level, new WallInfo([0,300],[0,756],12), height-11, PhotoBasis,11,finish:"Dark stone");
                AddWall(level, new WallInfo([42,300],[42,756],2), 11, PhotoBasis,glazed:true);
                AddWall(level, new WallInfo([0,300],[42,300],12), 11, PhotoBasis,finish:"Dark stone");
                AddWall(level, new WallInfo([0,756],[42,756],12), 11, PhotoBasis,finish:"Dark stone");
                foreach (var y in new[] { 336.0, 432.0, 528.0, 624.0, 720.0 })
                    AddWall(level, new WallInfo([41,y-1.25],[41,y+1.25],3),11,
                        PhotoBasis,finish:"Dark stone");
                AddWall(level,new WallInfo([-29,277],[-29,779],18),1.1,PhotoBasis,10.8,finish:"Pale concrete");
                foreach (var rect in data.FrontColumns.Where(b =>
                    (b[0][1] is > 0 and < 500) || (b[0][1] is > 600 and < 1056)))
                    AddColumnPier(level,rect,10.8,PhotoBasis + " Front column footprint from base DXF.","Dark stone");
                AddWall(level,new WallInfo([-51,114],[-51,942],54),1.1,PhotoBasis,10.8,finish:"Pale concrete");
            }
            else
            {
                AddWall(level,new WallInfo(a,b,12),height,PhotoBasis,finish:"Dark stone");
            }
        }
        AddBand(level, 6, height-.23, .23, "Dark stone");
        if (number == 4)
        {
            AddBand(level, 30, height-.55, .55, "Pale concrete");
            AddBand(level, 48, height-.25, .8, "Pale concrete");
        }
    }

    private void AddBand(Level level, double projection, double offset, double thickness, string finish)
    {
        double[][] edge = [[-projection,-projection],[1824+projection,-projection],
            [1824+projection,1056+projection],[-projection,1056+projection]];
        // Return the projecting faces at all four corners.
        for (int i=0; i<edge.Length; i++)
            AddWall(level,new WallInfo(edge[i],edge[(i+1)%edge.Length],projection*2),
                thickness,PhotoBasis,offset,finish:finish);
    }

    private void AddFacade(Level level, double height)
    {
        // Plan jambs control the repeat. Heights are approximate and based on the photo.
        const double sill = 2.5;
        const double head = 7.5;
        for (int side = 0; side < perimeter.Length; side++)
        {
            var a = perimeter[side];
            var b = perimeter[(side+1)%perimeter.Length];
            const string note = "Existing façade. Plan jamb spacing from base DXF. Vertical dimensions provisional.";
            AddWall(level,new WallInfo(a,b,8),sill,note,finish:"Pale concrete");
            AddWall(level,new WallInfo(a,b,8),height-head,note,head,finish:"Pale concrete");
            var bays = data.Windows.Where(bay => bay.Side == side).OrderBy(bay => bay.Start);
            var previous = 0.0;
            var length = side % 2 == 0 ? 1824 : 1056;
            foreach (var bay in bays)
            {
                AddFacadeSpan(level,side,previous,bay.Start,sill,head,note,false);
                AddFacadeSpan(level,side,bay.Start,bay.End,sill,head,note,true);
                previous = bay.End;
            }
            AddFacadeSpan(level,side,previous,length,sill,head,note,false);
            // Group the finer CAD window divisions with taller projecting piers.
            int interval = side % 2 == 0 ? 4 : 6;
            foreach (var station in bays.Select((bay,index)=>(bay,index))
                .Where(item=>item.index % interval == 0)
                .Select(item=>item.bay.Start-3).Where(station=>station>12 && station<length-12))
            {
                double[] At(double s) => side switch
                {
                    0 => [s,-8], 1 => [1832,s], 2 => [s,1064], _ => [-8,s]
                };
                AddWall(level,new WallInfo(At(station-5),At(station+5),12),
                    height,PhotoBasis,finish:"Pale concrete");
            }
        }
        foreach (var rect in data.FrontColumns)
            AddColumnPier(level,rect,height,PhotoBasis + " Front column footprint from base DXF.","Pale concrete");
        AddBand(level, 12, height-.6, .65, "Pale concrete");
        AddWall(level,new WallInfo([-39,-58],[-39,1114],78),.65,PhotoBasis,height-.6,finish:"Pale concrete");
    }

    private void AddFacadeSpan(Level level, int side, double start, double end,
        double sill, double head, string note, bool glazed)
    {
        if ((end-start)/12 <= doc.Application.ShortCurveTolerance) return;
        double[] At(double station) => side switch
        {
            0 => [station,0], 1 => [1824,station], 2 => [station,1056], _ => [0,station]
        };
        AddWall(level,new WallInfo(At(start),At(end),glazed ? 2 : 8),head-sill,note,sill,glazed,
            glazed ? null : "Pale concrete");
    }

    private WallType GlazingType(WallType basis)
    {
        if (glazingType is not null) return glazingType;
        const string typeName = "City Hall - Existing Façade Glazing";
        var type = All<WallType>().FirstOrDefault(item => item.Name == typeName)
            ?? (WallType)basis.Duplicate(typeName);
        const string materialName = "City Hall - Existing Glazing";
        var material = All<Material>().FirstOrDefault(item => item.Name == materialName)
            ?? (Material)doc.GetElement(Material.Create(doc, materialName));
        material.Color = new Autodesk.Revit.DB.Color(126,168,194);
        material.Transparency = 65;
        using var structure = type.GetCompoundStructure();
        structure.SetMaterialId(0,material.Id);
        type.SetCompoundStructure(structure);
        glazingType = type;
        return type;
    }

    private WallType FinishType(WallType basis, string finish)
    {
        var key = (finish,basis.Id);
        if (finishTypes.TryGetValue(key,out var type)) return type;
        var materialName = "City Hall - " + finish;
        var material = All<Material>().FirstOrDefault(item=>item.Name == materialName)
            ?? (Material)doc.GetElement(Material.Create(doc,materialName));
        material.Color = finish == "Dark stone"
            ? new Autodesk.Revit.DB.Color(63,66,69) : new Autodesk.Revit.DB.Color(216,207,187);
        var typeName = $"{basis.Name} - {finish}";
        type = All<WallType>().FirstOrDefault(item=>item.Name==typeName)
            ?? (WallType)basis.Duplicate(typeName);
        using var structure = type.GetCompoundStructure();
        structure.SetMaterialId(0,material.Id);
        type.SetCompoundStructure(structure);
        finishTypes.Add(key,type);
        return type;
    }

    private void AddWall(Level level, WallInfo input, double height, string note,
        double offset = 0, bool glazed = false, string? finish = null)
    {
        // Use the same thousandth-inch precision for the cache, name and physical layer.
        var width = Math.Round(input.Width, 3, MidpointRounding.AwayFromZero);
        if (!widths.TryGetValue(width, out var type))
        {
            var original = All<WallType>().First(t => t.Kind == WallKind.Basic);
            var stem = FormattableString.Invariant($"City Hall - {width:0.###} in Generic");
            var taken = All<WallType>().Select(candidate => candidate.Name)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            var name = stem;
            for (int i = 2; taken.Contains(name); i++) name = $"{stem} ({i})";
            type = (WallType)original.Duplicate(name);
            using var structure = type.GetCompoundStructure();
            var end = structure.EndCap;
            var wrapping = structure.OpeningWrapping;
            structure.SetLayers(new[] { new CompoundStructureLayer(width/12,
                MaterialFunctionAssignment.Structure, ElementId.InvalidElementId) });
            if (structure.EndCap != end) structure.EndCap = end;
            if (structure.OpeningWrapping != wrapping) structure.OpeningWrapping = wrapping;
            type.SetCompoundStructure(structure);
            widths.Add(width, type);
        }
        var axis = Line.CreateBound(Pt(input.A,level.ProjectElevation),Pt(input.B,level.ProjectElevation));
        if (glazed) type = GlazingType(type);
        else if (finish is not null) type = FinishType(type,finish);
        var wall = Wall.Create(doc, axis, type.Id, level.Id, height,offset,false,false);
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
        if (type.ViewFamily == ViewFamily.FloorPlan && prefix != "ROOF")
        {
            using var range = view.GetViewRange();
            range.SetLevelId(PlanViewPlane.CutPlane, level.Id);
            range.SetOffset(PlanViewPlane.CutPlane, 4);
            view.SetViewRange(range);
        }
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
            Max=new XYZ(halfWidth,182,depth) };
        var type = All<ViewFamilyType>().First(v=>v.ViewFamily==ViewFamily.Section);
        var view = ViewSection.CreateSection(doc,type.Id,box);
        Configure(view,name,existing);
        Sheet(view,number,name);
    }
}
