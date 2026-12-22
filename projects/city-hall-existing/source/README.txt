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


Level 01 is the local datum. Level 02 is +15 ft, Levels 03 through 17 increase
by 9 ft per floor, and the assumed roof level is +159 ft. These are provisional
floor-to-floor heights for field verification. Model geometry is Existing.
Demolition sheets are ready for marking. No proposed construction is modeled.

The 152 ft by 88 ft base-plan control rectangle and core repeat at each level.
The CAD base plan locates six elevator cars and two stair enclosures. Their
extents serve as provisional slab voids. Pit, overrun, hoistway clearance,
landings, stairs and elevator equipment require field verification.

Levels 12 through 17 include partition axes inferred from paired DWG wall
faces and furniture guide lines from the source furniture layer. The original
2005 floor CAD was used as a common series for consistent alignment; the
later issued DWG copies and PDFs should be reconciled in the field. Partition
locations, exact wall types, doors, ceilings and finishes require verification.
Level 08 has an unscaled egress diagram. Other unsupported floors receive the
core and tower envelope without transposing floor-specific partitions.
The Theater Row PDFs depict a separate building.

The roof is represented by a provisional flat footprint with a 3 ft parapet.
The podium footprint, cladding, glazing pattern, façade projections, roof
equipment and construction assemblies require survey information. Elevations
are orthographic exterior views created with section view types. The sheets
are title-blockless and use phase labels in their titles. RCP and finish
sheets are starter views for field notes. Their visibility and cropping should
be verified after generation.

The add-in was compiled against Revit 2026 API reference assemblies. Execute
it locally to verify Revit element creation and save the RVT.
