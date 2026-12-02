# GCS Smith Athletics · Existing conditions

This package reconstructs the pool, terrace and locker-room addition at Ben L. Smith Senior High School using the seven uploaded architectural images. The model uses architectural drawing elevations and Revit internal feet. Treat the original construction shown on those sheets as Existing, including work originally called new. The existing cafeteria, gymnasiums and auditorium serve as site context in the drawings and lack a dimensioned building set.

## Run once in Revit 2026

1. Download this folder from the `gcs-smith-athletics` branch. If downloading the repository as a ZIP, extract it first and open `projects/gcs-smith-athletics`.
2. With Revit closed, install **Revit 2026 US English Imperial family content** if needed. Open PowerShell in this folder and run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\Install.ps1
   ```

3. Open Revit 2026 and start a new project with the US Imperial Architectural template or your firm template. Template annotations and family instances are allowed. The project needs the Existing and New Construction phases and must start without walls, floors, roofs or ceilings. Choose **Add-Ins → External Tools → Build Smith Existing Conditions** and select where to save the RVT. Save in a new location for the first verification run.
4. Open the **Smith – Existing** floor plan, roof plan, four exterior views and 3D view. Open the **Smith – Demolition Plan** and **Smith – New Construction Plan** to verify the phase filters. Review the opening marks and the uncertainties table before using the model for renovation documentation.

The add-in reads embedded coordinates and creates all included elements automatically. The ZIP includes a precompiled add-in, so its installer does not require the .NET SDK. For a custom source build, remove the bundled precompiled DLL and install the .NET 8 SDK. No Python or extra plug-in is required to build the model. If Autodesk family files are installed outside the standard library, set the user environment variable `SMITH_REVIT_CONTENT` to that folder and restart Revit. If an opening’s wall-hosted family is unavailable or cannot be placed, the add-in makes a native rectangular wall cut at the scheduled size. An opening review dialog lists these marks after saving the RVT. Replace a temporary cut with a wall-hosted family when firm content is available. Door and window sizes are selected programmatically. Standard stock families are used to represent glazed, storefront and overhead openings where available, with generic fallbacks documented below.

## Package contents

- `geometry.json` holds the exact data read by the add-in, including element stations, slab profiles and pool bottom elevations. Coordinates are in feet, with X east, Y north and geometry heights relative to deck elevation 829′-7″ (site plan and Smith elevations).
- `geometry.py` regenerates the coordinate data. `previews.py` checks wall-host coverage, opening clearances, pool slab area and deepest spot before writing the SVGs. Both use the Python 3 standard library.
- `BuildCommand.cs`, `SmithExisting.csproj` and `Install.ps1` form the Revit automation package.
- `previews/` contains the [floor plan](previews/floor-plan.svg), [roof plan](previews/roof-plan.svg), [east](previews/elevation-east.svg), [west](previews/elevation-west.svg), [north](previews/elevation-north.svg) and [south](previews/elevation-south.svg) elevations, plus [isometric](previews/isometric.svg) and [cutaway](previews/cutaway.svg) views. The orthographic drawings print at ⅛″ = 1′-0″ at 100% with a scale bar. SVGs are generated from model coordinates and use simplified linework. The Revit views are generated when the add-in runs.

The source generates 51 individually editable walls, 26 hosted door/window instances, a deck with a native sketched pool opening, wing/terrace/platform slabs, 14 individually editable pool bottom slabs, three footprint roofs and two ceilings. The pool shell is built from wall profiles and shape-edited slab panels. Structural thicknesses and opening family type sizes are editable. Datum levels and views support Existing and New Construction.

## Dimension review

Use these items as the review list. Values identified as read from a drawing are subject to verification against the original-scale sheet and current conditions.

| Item | Basis and remaining uncertainty |
| --- | --- |
| Overall pool hall | A-3 Smith 138′-6″ face dimension and reading of A-2 94′-7″ transverse control were used for the control polygon. Face-of-wall-below versus face-of-panel alignment, minor offsets and panel reveals need verification. A-3 is shared with Grimsley and the Grimsley overall length was discarded. |
| Locker-room footprint | A-2 Smith 45′-4″ wing dimension registers the scan to the A-3 pool edge. The partition centerlines and door stations between legible control points come from proportional photo registration. The mixed references to finish face, CMU face, centerline and older adjacent building were not resolved to construction-document tolerance. The reconstructed A-2 wall layout and offsets require comparison to an original or calibrated scan. |
| Wall types and joins | A-2 calls out 8″ panels and nominal brick/CMU. The model uses generic 8″ precast, 12″ brick/CMU, 8″ CMU and 4″ office partition types. Layers are generic and some thin partitions, panel joints and localized thickening are unresolved. Check the native joins after the local build. |
| Pool plan | A-3 and A-8 give a 75′-1″ transverse swim dimension and 42′ dive side. The 60′ lap span and 34′ diving extension govern the modeled L-shaped pool. Deck setbacks were interpreted from the photo and the pool wall axes follow the current sketch control lines. Confirm offsets from tile face to concrete and reconcile the deck-to-gutter detail with the plan. |
| Pool depth | A-8 Smith D–D controls the lap cross slope. A-3 gives diving depth cues up to 12′. The intermediate dive stationing uses an interpretation of the 19′, 9′ and 6′ runs shown in A-8 Grimsley A–A and is provisional for Smith. The programmed basin runs from about 5′–6′ below the nominal deck to 12′ at the deep end. Confirm waterline datum, Smith-specific radii, gutter and transition profile. The model uses planar panels to approximate curved transitions. |
| Roofs | Main slope is derived from the beam-height readings on the Smith elevations and A-8. Roof assemblies are nominal single-layer Revit types. The low wing slope, roof/beam vertical relationship, 18″ main and 9″ low provisional overhangs, the terrace notch and chlorine overhang need verification. Roof-mounted equipment, gutters and fascia are not included. |
| Ceilings and platform | The locker ceiling is represented by a single native ceiling at a provisional 9′. The 8′ office ceiling is modeled separately. Confirm exposed vs. closed deck areas, ceiling extents, room-specific elevations and the seating platform rim and stair geometry. |
| Door and window schedule | A-4 controls nominal scheduled dimensions and storefront assembly widths. A-3 and A-8 control orientation and approximate W-1 placement. Door 7 is marked Grimsley only and is omitted. W-1 head, sill and exact stations, W-2 stations and storefront masonry opening fit, roll-up sill and door swings need checking. Generic stock family substitutions may represent a multi-panel opening as one cut with simplified leaves. Terrace door and window positions were adjusted within the host to avoid overlaps. |
| Chlorine room | A-2 inset and site plan document it at the older areaway. The model includes a separate room whose site coordinates, orientation, relationship to the existing building, and top-of-paving datum are provisional. |
| Excluded or unresolved detail | Adjacent campus buildings, grading, foundations below the building, curbs, detailed pool gutters and rails, diving stands, equipment, toilet fixtures, bleachers, stairs, fences and site structures are excluded. Original design conditions and subsequent alterations require field verification. |

## Verification status

The C# command compiled against Revit 2026.0.4 API assemblies with warnings treated as errors. The coordinate check and XML parse passed for all eight SVGs. The add-in has not been executed in Revit 2026. The SVGs come from the exact embedded coordinates. They are useful for comparing the model extents, slab breaks and openings before running Revit. Check the local RVT for wall profile behavior, slab seams, family flex, storefront and overhead door representation, elevation cropping and phase visibility before production use.
