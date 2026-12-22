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


Ground is the local 0 ft datum. Level 01 is +4 ft and Level 02 is +19 ft.
Levels 03 through 17 increase by 9 ft per floor; the assumed roof is +163 ft.
The Level 00 site view includes a limited front sidewalk, landing and eight
6 in rises modeled as stepped slabs with 12 in treads. Verify grades, railings,
stair dimensions and accessible approaches in the field. These are provisional
floor-to-floor heights for field verification. Model geometry is Existing.
Demolition sheets are ready for marking. No proposed construction is modeled.

The 152 ft by 88 ft base-plan control rectangle and core repeat at each level.
The CAD base plan locates six elevator cars and two stair enclosures. Their
extents serve as provisional slab voids. Pit, overrun, hoistway clearance,
landings, stairs and elevator equipment require field verification.

Levels 12 through 17 include partitions inferred from paired DWG wall
faces. Levels 12 and 17 additionally have perimeter room partitions traced
from the existing plan PDFs and registered to the base DXF. The PDF traces
use a nominal 5 in wall and preserve the depicted door gaps. The DWGs for
Levels 13 through 16 primarily document the core-adjacent partitions and
lack enough information to recreate their full room layouts. Level 08 has
an unscaled egress diagram. Other floors receive the common core and shell.
The Theater Row PDFs depict a separate building.

The tower façade has editable glazed panels and opaque piers bounded by the
base-DXF jamb stations. Typical sill and head assumptions are 2 ft 6 in and
7 ft 6 in above floor. The street photo informs the three-level dark base,
recessed glass entry, canopy, repeated projecting tower bands, grouped piers
and roof cornice. The entrance is placed on the west short face as a modeling
assumption. The model keeps the documented plan control footprint. Verify
entrance orientation, any podium extensions, heights, profiles and materials
in the field. Glazing is modeled as generic walls with transparent material.
The sheets are title-blockless. RCP and finish sheets are starter views for
field notes. Verify view range, cropping and visibility after generation.
Run this revised generator in a fresh project and save the result as a new
RVT to retain the earlier model and any edits.

The add-in was compiled against Revit 2026 API reference assemblies. Execute
it locally to verify Revit element creation and save the RVT.
