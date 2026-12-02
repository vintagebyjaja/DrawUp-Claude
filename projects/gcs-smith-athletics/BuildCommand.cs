using System.IO;
using System.Reflection;
using System.Text.Json;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Structure;
using Autodesk.Revit.UI;
using Microsoft.Win32;

namespace SmithExisting;

[Transaction(TransactionMode.Manual)]
public sealed class BuildCommand : IExternalCommand
{
    public Result Execute(ExternalCommandData commandData, ref string message, ElementSet elements)
    {
        Document? doc = commandData.Application.ActiveUIDocument?.Document;
        if (doc is null || doc.IsFamilyDocument)
        {
            message = "Open a blank US Imperial architectural project before running the command.";
            return Result.Failed;
        }

        var save = new SaveFileDialog
        {
            FileName = "GCS Smith Athletics - Existing.rvt",
            Filter = "Revit project (*.rvt)|*.rvt",
            OverwritePrompt = true
        };
        if (save.ShowDialog() != true) return Result.Cancelled;

        try
        {
            var assembly = Assembly.GetExecutingAssembly();
            var resource = assembly.GetManifestResourceNames().Single(name => name.EndsWith(".geometry.json"));
            using var stream = assembly.GetManifestResourceStream(resource)!;
            var data = JsonSerializer.Deserialize<Geometry>(stream,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
            var builder = new Builder(doc, data);
            builder.Run();
            doc.SaveAs(save.FileName, new SaveAsOptions { OverwriteExistingFile = true });
            TaskDialog.Show("Smith Existing Conditions", "Saved " + save.FileName +
                "\nReview the verification views and the unresolved dimensions in README.md.");
            if (builder.OpeningNotes.Count > 0)
            {
                var review = new TaskDialog("Smith opening review")
                {
                    MainInstruction = $"{builder.OpeningNotes.Count} scheduled openings need a door or window family",
                    MainContent = "The RVT includes native wall cuts for these openings. Use the marks below to locate them.",
                    ExpandedContent = string.Join(Environment.NewLine, builder.OpeningNotes)
                };
                review.Show();
            }
            return Result.Succeeded;
        }
        catch (Exception exception)
        {
            message = exception.ToString();
            return Result.Failed;
        }
    }
}

internal sealed record Geometry(double DeckElevation, WallData[] Walls, OpeningData[] Openings,
    SurfaceData[] Floors, SurfaceData[] Roofs, SurfaceData[] Ceilings, BottomData[] PoolBottom);
internal sealed record WallData(string Id, double[] A, double[] B, string Kind, double Height,
    double EndHeight, double Base, double BottomA, double BottomB, string Source);
internal sealed record OpeningData(string Mark, string Host, double Station, double Width, double Height,
    double Sill, string Category, string Kind, string Source);
internal sealed record SurfaceData(string Id, double[][] Loop, double[][]? Hole, double Z,
    double Thickness, double Slope, int Edge);
internal sealed record BottomData(double[][] Loop, double[] Z);

internal sealed class Builder(Document doc, Geometry data)
{
    private readonly Dictionary<string, Wall> walls = new();
    private readonly Dictionary<string, WallType> wallTypes = new();
    private readonly Dictionary<(Type, double), HostObjAttributes> slabTypes = new();
    private readonly Dictionary<(string, double, double), FamilySymbol> symbols = new();
    private Phase existing = null!;
    private Phase future = null!;
    private Level deck = null!;
    public List<string> OpeningNotes { get; } = new();

    public void Run()
    {
        if (Collect<Level>().Any(level => level.Name == "Smith – Existing Deck"))
            throw new InvalidOperationException("This document already contains the Smith model. Open a new project to run the build again.");

        var types = new[] { typeof(Wall), typeof(Floor), typeof(RoofBase), typeof(Ceiling) };
        var firstModeledElement = new FilteredElementCollector(doc)
            .WhereElementIsNotElementType()
            .WherePasses(new ElementMulticlassFilter(types))
            .FirstElement();
        if (firstModeledElement is not null)
            throw new InvalidOperationException($"Start a new project without building geometry. Found {firstModeledElement.GetType().Name} ({firstModeledElement.Id}).");

        using var transaction = new Transaction(doc, "Build Smith existing conditions");
        transaction.Start();
        try
        {
            var phases = doc.Phases.Cast<Phase>().ToArray();
            existing = phases.FirstOrDefault(phase => phase.Name == "Existing")
                ?? throw new InvalidOperationException("The project needs a phase named Existing.");
            future = phases.FirstOrDefault(phase => phase.Name == "New Construction")
                ?? throw new InvalidOperationException("The project needs a phase named New Construction.");
            deck = Level.Create(doc, data.DeckElevation);
            deck.Name = "Smith – Existing Deck";
            foreach (var input in data.Walls) AddWall(input);
            foreach (var input in data.Floors) AddFloor(input);
            foreach (var input in data.PoolBottom) AddPoolBottom(input);
            foreach (var input in data.Roofs) AddRoof(input);
            foreach (var input in data.Ceilings) AddCeiling(input);
            foreach (var input in data.Openings) AddOpening(input);
            AddViews();
            if (transaction.Commit() != TransactionStatus.Committed)
                throw new InvalidOperationException("Revit did not commit the model transaction.");
        }
        catch
        {
            if (transaction.GetStatus() == TransactionStatus.Started) transaction.RollBack();
            throw;
        }
    }

    private IEnumerable<T> Collect<T>() where T : Element =>
        new FilteredElementCollector(doc).OfClass(typeof(T)).Cast<T>();

    private void SetExisting(Element element, string label)
    {
        var phase = element.get_Parameter(BuiltInParameter.PHASE_CREATED);
        if (phase is null || (phase.AsElementId() != existing.Id && (phase.IsReadOnly || !phase.Set(existing.Id))))
            throw new InvalidOperationException($"Cannot assign Existing phase to {label} ({element.Id}).");
        element.get_Parameter(BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS)?.Set(label);
    }

    private XYZ Point(double[] point, double z = 0) => new(point[0], point[1], deck.Elevation + z);

    private static void SetThickness(HostObjAttributes type, double thickness, MaterialFunctionAssignment function)
    {
        // Start with the duplicated type's category-specific edge settings.
        using var structure = type.GetCompoundStructure()
            ?? throw new InvalidOperationException($"{type.Name} has no compound structure.");
        var endCap = structure.EndCap;
        var openingWrapping = structure.OpeningWrapping;
        var layer = new CompoundStructureLayer(thickness, function, ElementId.InvalidElementId);
        structure.SetLayers(new[] { layer });
        if (structure.EndCap != endCap) structure.EndCap = endCap;
        if (structure.OpeningWrapping != openingWrapping) structure.OpeningWrapping = openingWrapping;
        type.SetCompoundStructure(structure);
    }

    private void AddWall(WallData input)
    {
        if (!wallTypes.TryGetValue(input.Kind, out var type))
        {
            var original = Collect<WallType>().First(candidate => candidate.Kind == WallKind.Basic);
            type = (WallType)original.Duplicate("Smith – " + input.Kind);
            var inches = input.Kind.Contains("12 in") ? 12 : input.Kind.Contains("4 in") ? 4 : 8;
            SetThickness(type, inches / 12.0, MaterialFunctionAssignment.Structure);
            wallTypes.Add(input.Kind, type);
        }

        Wall wall;
        if (input.BottomA != 0 || input.BottomB != 0 || Math.Abs(input.Height - input.EndHeight) > 1e-6)
        {
            XYZ[] points =
            [
                Point(input.A, input.Base + input.BottomA), Point(input.B, input.Base + input.BottomB),
                Point(input.B, input.Base + input.EndHeight), Point(input.A, input.Base + input.Height)
            ];
            IList<Curve> profile = points.Select((point, index) =>
                (Curve)Line.CreateBound(point, points[(index+1)%points.Length])).ToList();
            var axis = Point(input.B) - Point(input.A);
            var normal = axis.CrossProduct(XYZ.BasisZ).Normalize();
            wall = Wall.Create(doc, profile, type.Id, deck.Id, false, normal);
        }
        else
        {
            // Wall.Create expects a line at the level and a separate base offset.
            wall = Wall.Create(doc, Line.CreateBound(Point(input.A), Point(input.B)), type.Id,
                deck.Id, input.Height, input.Base, false, false);
        }
        SetExisting(wall, input.Id + " | " + input.Source);
        walls.Add(input.Id, wall);
    }

    private T SurfaceType<T>(double thickness, MaterialFunctionAssignment function) where T : HostObjAttributes
    {
        var key = (typeof(T), thickness);
        if (!slabTypes.TryGetValue(key, out var type))
        {
            var original = Collect<T>().First(candidate => candidate.GetCompoundStructure() is not null
                && (candidate is not FloorType floor || !floor.IsFoundationSlab));
            type = (T)original.Duplicate($"Smith – {typeof(T).Name} {thickness*12:0.##} in");
            SetThickness(type, thickness, function);
            slabTypes.Add(key, type);
        }
        return (T)type;
    }

    private CurveLoop Loop(double[][] points, double z = 0)
    {
        var loop = new CurveLoop();
        for (int i = 0; i < points.Length; i++)
            loop.Append(Line.CreateBound(Point(points[i], z), Point(points[(i+1)%points.Length], z)));
        return loop;
    }

    private Floor AddFloor(SurfaceData input)
    {
        var profiles = new List<CurveLoop> { Loop(input.Loop) };
        if (input.Hole is not null) profiles.Add(Loop(input.Hole.Reverse().ToArray()));
        var type = SurfaceType<FloorType>(input.Thickness, MaterialFunctionAssignment.Structure);
        var floor = Floor.Create(doc, profiles, type.Id, deck.Id);
        floor.get_Parameter(BuiltInParameter.FLOOR_HEIGHTABOVELEVEL_PARAM).Set(input.Z);
        SetExisting(floor, input.Id);
        return floor;
    }

    private void AddPoolBottom(BottomData input)
    {
        var floor = AddFloor(new SurfaceData("Pool shell bottom", input.Loop, null, input.Z[0], .75, 0, 0));
        if (input.Z.All(z => Math.Abs(z - input.Z[0]) < 1e-7)) return;
        doc.Regenerate();
        var editor = floor.GetSlabShapeEditor();
        editor.Enable();
        doc.Regenerate();
        foreach (var vertex in editor.SlabShapeVertices.Cast<SlabShapeVertex>().ToArray())
        {
            var position = vertex.Position;
            var index = Array.FindIndex(input.Loop, p =>
                Math.Abs(position.X-p[0]) < .001 && Math.Abs(position.Y-p[1]) < .001);
            if (index < 0) throw new InvalidOperationException("Pool slab vertex could not be matched.");
            editor.ModifySubElement(vertex, input.Z[index] - input.Z[0]);
        }
    }

    private void AddRoof(SurfaceData input)
    {
        var type = SurfaceType<RoofType>(input.Thickness, MaterialFunctionAssignment.Structure);
        var outline = new CurveArray();
        var edges = Loop(input.Loop).ToList();
        foreach (var edge in edges) outline.Append(edge);
        // The Revit factory requires an initialized mapping despite the out signature.
        var mapping = new ModelCurveArray();
        var roof = doc.Create.NewFootPrintRoof(outline, deck, type, out mapping);
        roof.get_Parameter(BuiltInParameter.ROOF_LEVEL_OFFSET_PARAM).Set(input.Z);
        doc.Regenerate();
        if (input.Slope != 0)
        {
            var edge = edges[input.Edge];
            var target = edge.Evaluate(.5, true);
            var line = mapping.Cast<ModelCurve>().MinBy(curve =>
                curve.GeometryCurve.Evaluate(.5, true).DistanceTo(target))!;
            roof.set_DefinesSlope(line, true);
            roof.set_SlopeAngle(line, Math.Atan(input.Slope));
        }
        SetExisting(roof, input.Id);
    }

    private void AddCeiling(SurfaceData input)
    {
        var type = SurfaceType<CeilingType>(input.Thickness, MaterialFunctionAssignment.Finish2);
        var ceiling = Ceiling.Create(doc, new List<CurveLoop> { Loop(input.Loop) }, type.Id, deck.Id);
        ceiling.get_Parameter(BuiltInParameter.CEILING_HEIGHTABOVELEVEL_PARAM).Set(input.Z);
        SetExisting(ceiling, input.Id);
    }

    private static string[] StockFamilyNames(OpeningData input) => (input.Category, input.Kind) switch
    {
        ("window", _) => ["Window-Fixed", "Fixed", "M_Fixed", "M_Window-Fixed"],
        (_, "Entry storefront") => ["Door-Double-Glass", "Double-Glass", "Door-Double-Flush", "Double-Flush", "Double-Flush_Dbl Acting", "Door-Double-Swing", "M_Double-Flush"],
        (_, "Terrace storefront" or "Glazed") => ["Door-Single-Glass", "Single-Glass", "Door-Single-Flush", "Single-Flush"],
        (_, "Roll-up") => ["Door-Overhead-Rolling", "Door-Overhead-Sectional", "Overhead-Sectional", "Door-Double-Flush", "Double-Flush"],
        _ => ["Door-Single-Flush", "Single-Flush", "M_Single-Flush"]
    };

    private FamilySymbol OpeningType(OpeningData input)
    {
        var names = StockFamilyNames(input);
        var category = input.Category == "window" ? BuiltInCategory.OST_Windows : BuiltInCategory.OST_Doors;
        var matching = new FilteredElementCollector(doc).OfCategory(category).OfClass(typeof(FamilySymbol))
            .Cast<FamilySymbol>().ToList();
        FamilySymbol? source = null;
        foreach (var name in names)
        {
            source = matching.FirstOrDefault(symbol => string.Equals(symbol.FamilyName, name,
                StringComparison.OrdinalIgnoreCase));
            if (source is not null) break;
            var file = FindStockFamily(name);
            if (file is null || !doc.LoadFamily(file, out var family)) continue;
            source = family.GetFamilySymbolIds().Select(id => doc.GetElement(id)).OfType<FamilySymbol>().FirstOrDefault();
            if (source is not null) break;
        }
        if (source is null)
            throw new InvalidOperationException($"Missing stock wall-hosted content for {input.Mark}: " +
                string.Join(", ", names) + ". Install Revit 2026 US English content or set SMITH_REVIT_CONTENT.");

        var key = (source.FamilyName, input.Width, input.Height);
        if (symbols.TryGetValue(key, out var reused)) return reused;

        var typeName = $"Smith {input.Kind} {input.Width*12:0.###} x {input.Height*12:0.###} in";
        var symbol = source.Family.GetFamilySymbolIds().Select(id => doc.GetElement(id))
            .OfType<FamilySymbol>().FirstOrDefault(candidate => candidate.Name == typeName)
            ?? (FamilySymbol)source.Duplicate(typeName);
        SetSize(symbol, input.Width, BuiltInParameter.FAMILY_WIDTH_PARAM, "Width");
        SetSize(symbol, input.Height, BuiltInParameter.FAMILY_HEIGHT_PARAM, "Height");
        symbol.Activate();
        doc.Regenerate();
        symbols.Add(key, symbol);
        return symbol;
    }

    private static void SetSize(FamilySymbol symbol, double value, BuiltInParameter parameter, string name)
    {
        var target = symbol.get_Parameter(parameter) ?? symbol.LookupParameter(name);
        if (target is null || (target.IsReadOnly && Math.Abs(target.AsDouble()-value) > .0001))
            throw new InvalidOperationException($"{symbol.FamilyName}: {name} must be a writable type dimension.");
        if (!target.IsReadOnly) target.Set(value);
    }

    private Dictionary<string, string>? contentFiles;
    private string? FindStockFamily(string name)
    {
        if (contentFiles is null)
        {
            contentFiles = new(StringComparer.OrdinalIgnoreCase);
            var standard = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
                "Autodesk", "RVT 2026", "Libraries");
            foreach (var root in new[] { Environment.GetEnvironmentVariable("SMITH_REVIT_CONTENT"), Path.Combine(standard, "English-Imperial"), standard })
            {
                if (string.IsNullOrWhiteSpace(root) || !Directory.Exists(root)) continue;
                var options = new EnumerationOptions { IgnoreInaccessible = true, RecurseSubdirectories = true,
                    AttributesToSkip = FileAttributes.ReparsePoint };
                foreach (var file in Directory.EnumerateFiles(root, "*.rfa", options))
                    contentFiles.TryAdd(Path.GetFileNameWithoutExtension(file), file);
            }
        }
        return contentFiles.GetValueOrDefault(name);
    }

    private void AddOpening(OpeningData input)
    {
        var host = walls[input.Host];
        var axis = data.Walls.Single(wall => wall.Id == input.Host);
        var origin = Point(axis.A);
        var direction = (Point(axis.B) - origin).Normalize();
        var location = origin + direction * input.Station + XYZ.BasisZ * input.Sill;
        using var attempt = new SubTransaction(doc);
        attempt.Start();
        try
        {
            var instance = doc.Create.NewFamilyInstance(location, OpeningType(input), host, deck, StructuralType.NonStructural);
            if (instance.Host?.Id != host.Id)
                throw new InvalidOperationException($"Opening {input.Mark} was not hosted on {input.Host}.");
            var sill = instance.get_Parameter(BuiltInParameter.INSTANCE_SILL_HEIGHT_PARAM)
                       ?? instance.get_Parameter(BuiltInParameter.INSTANCE_ELEVATION_PARAM);
            if (sill is not null && !sill.IsReadOnly) sill.Set(input.Sill);
            instance.get_Parameter(BuiltInParameter.ALL_MODEL_MARK)?.Set(input.Mark);
            SetExisting(instance, input.Host + " | " + input.Source + " | " + input.Kind);
            if (attempt.Commit() != TransactionStatus.Committed)
                throw new InvalidOperationException("Revit could not place the selected family.");
        }
        catch (Exception exception) when (exception is InvalidOperationException
            or Autodesk.Revit.Exceptions.ArgumentException
            or Autodesk.Revit.Exceptions.InvalidOperationException)
        {
            if (attempt.GetStatus() == TransactionStatus.Started) attempt.RollBack();
            symbols.Clear();
            var left = location - direction * (input.Width / 2);
            var right = location + direction * (input.Width / 2) + XYZ.BasisZ * input.Height;
            var opening = doc.Create.NewOpening(host, left, right);
            if (opening.ArePhasesModifiable()) opening.CreatedPhaseId = existing.Id;
            var review = $"{input.Mark} on {input.Host} ({input.Width:0.###} × {input.Height:0.###} ft)";
            opening.get_Parameter(BuiltInParameter.ALL_MODEL_MARK)?.Set(input.Mark);
            opening.get_Parameter(BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS)?.Set("Smith scheduled opening " + review);
            OpeningNotes.Add(review + " — " + exception.Message);
        }
    }

    private ViewFamilyType ViewType(ViewFamily family) =>
        Collect<ViewFamilyType>().First(type => type.ViewFamily == family);

    private void ConfigureView(View view, string name, Phase phase)
    {
        view.Name = name;
        view.ViewTemplateId = ElementId.InvalidElementId;
        view.get_Parameter(BuiltInParameter.VIEW_PHASE).Set(phase.Id);
        var filterName = phase.Id == existing.Id ? "Show Complete" :
            name.Contains("Demolition") ? "Show Previous + Demo" : "Show Previous + New";
        var filter = Collect<PhaseFilter>().FirstOrDefault(candidate => candidate.Name == filterName);
        if (filter is not null) view.get_Parameter(BuiltInParameter.VIEW_PHASE_FILTER).Set(filter.Id);
        if (view is not View3D) view.Scale = 96;
    }

    private void AddViews()
    {
        var planType = ViewType(ViewFamily.FloorPlan);
        var plan = ViewPlan.Create(doc, planType.Id, deck.Id);
        ConfigureView(plan, "Smith – Existing Floor Plan", existing);
        var deckRange = plan.GetViewRange();
        deckRange.SetOffset(PlanViewPlane.BottomClipPlane, -13);
        deckRange.SetOffset(PlanViewPlane.ViewDepthPlane, -13);
        plan.SetViewRange(deckRange);
        foreach (var name in new[] { "Demolition Plan", "New Construction Plan" })
            ConfigureView(ViewPlan.Create(doc, planType.Id, deck.Id), "Smith – " + name, future);

        var roof = Level.Create(doc, deck.Elevation + data.Roofs[0].Z);
        roof.Name = "Smith – Pool Roof Low Edge";
        var roofPlan = ViewPlan.Create(doc, planType.Id, roof.Id);
        ConfigureView(roofPlan, "Smith – Existing Roof Plan", existing);
        var range = roofPlan.GetViewRange();
        range.SetOffset(PlanViewPlane.TopClipPlane, 18);
        range.SetOffset(PlanViewPlane.CutPlane, 15);
        range.SetOffset(PlanViewPlane.BottomClipPlane, -10);
        range.SetOffset(PlanViewPlane.ViewDepthPlane, -10);
        roofPlan.SetViewRange(range);

        var model = View3D.CreateIsometric(doc, ViewType(ViewFamily.ThreeDimensional).Id);
        ConfigureView(model, "Smith – Existing 3D", existing);

        var outside = new (string Name, XYZ Point, XYZ Direction)[]
        {
            ("East", new XYZ(118, 45, deck.Elevation), -XYZ.BasisX),
            ("West", new XYZ(-26, 45, deck.Elevation), XYZ.BasisX),
            ("North", new XYZ(47, 161, deck.Elevation), -XYZ.BasisY),
            ("South", new XYZ(47, -135, deck.Elevation), XYZ.BasisY)
        };
        foreach (var input in outside)
        {
            // Section view volume uses its local X for sheet horizontal, Y vertical,
            // and Z for the viewing direction.
            var transform = Transform.Identity;
            transform.Origin = input.Point;
            transform.BasisX = XYZ.BasisZ.CrossProduct(input.Direction);
            transform.BasisY = XYZ.BasisZ;
            transform.BasisZ = input.Direction;
            var bounds = new BoundingBoxXYZ { Transform = transform,
                Min = new XYZ(-160, -18, 0), Max = new XYZ(160, 38, 280) };
            var view = ViewSection.CreateSection(doc, ViewType(ViewFamily.Section).Id, bounds);
            ConfigureView(view, "Smith – Existing " + input.Name + " Exterior", existing);
        }
    }
}
