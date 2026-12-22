City Hall Existing Conditions
Revit 2026 | Field verification model

This package contains source and data for review by your IT team.
The build uses the Revit 2026 assemblies installed on your workstation.

1. With Revit closed, open a terminal in this folder. Use an approved .NET 8 SDK.
   Run: dotnet build CityHall.csproj -c Release
   Output: bin\Release\net8.0-windows\CityHall.dll
2. Open the CityHallGenerator.addin manifest in a text editor and replace the
   Assembly placeholder with the full path to the built DLL. If the path
   contains an ampersand, enter &amp; in its place.
3. Place the edited manifest in %APPDATA%\Autodesk\Revit\Addins\2026.
4. Start a new US Imperial architectural project with Existing and New
   Construction phases. Run Add-Ins > External Tools > Build City Hall
   Existing Conditions and select the RVT save location.


Ground is the local 0 ft datum. Level 01 is +4 ft and its story is 15 ft.
Levels 02–04 have 12 ft story heights. Levels 05–17 form thirteen 9 ft
tower stories, starting at +55 ft, with the roof at +172 ft.
The Level 00 site view includes the provisional sidewalk, landing and steps.
Model elements are Existing. Demolition sheets are available for markup.

The 152 ft by 88 ft base-plan control rectangle and core repeat at each level.
The CAD base plan locates six elevator cars and two stair enclosures. Their
extents serve as provisional slab voids. Pit, overrun, hoistway clearance,
landings, stairs and elevator equipment require field verification.

Levels 02–11 use the Level 12 PDF/DWG partition layout as a provisional
copy, as requested. Level 12 uses its own trace. Levels 13–16 retain their
individual CAD layouts, with additional readable orthogonal wall runs
recovered after comparing the original and newer DWGs where available.
Unpaired wall edges use nominal 5 in width. Verify the inferred wall
location and missing perimeter rooms in the field. Level 17 uses its own
DWG and PDF trace. The Level 08 egress diagram can be used for comparison
with the copied layout during field verification.

S-01 references the existing Level 12 CAD and does not establish a separate
Level 01 plan. Level 01 uses the common CAD core and base-plan column
footprints as provisional references. The 607 Theatre Row files are for a
separate building.

The street photo informs the four-level base, recessed glass entry, canopy,
projecting tower bands and cornice. The base DXF supplies the footprints of
the front columns. They are modeled as editable rectangular piers. Verify
the vertical extents, the entrance orientation on the modeled west short
face, podium geometry, and exterior materials. Glazing is modeled as
generic walls with transparent material.

The sheets are title-blockless. RCP and finish sheets are starter views for
field notes. Verify view range, cropping and visibility after generation.
Run this revised generator in a fresh project and save the result as a new
RVT to retain the earlier model and any edits.

The add-in was compiled against Revit 2026 API reference assemblies. Execute
it locally to verify Revit element creation and save the RVT.
