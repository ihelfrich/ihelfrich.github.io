# Economics graph lab

The graph lab opens at `/economics-practice/graphs/`. Add `?model=money` to open the money market. Other model keys are `adas`, `ppc`, `phillips`, `funds`, `fx`, `market` and `cycle`. Every value in these diagrams belongs to a hypothetical teaching model.

The model registry in `packages/practice-graphs/models.ts` defines the axis labels, units, schedules and any pair of curves whose intersection the model uses. A curve moves horizontally or vertically in whole axis units from −3 to 3. A horizontal shift of a straight line by one unit changes its intercept by the negative of its slope. A vertical supply schedule moves along the quantity axis. The business cycle diagram compares output and trend at a common date.

Call `mountGraph(element, modelKey, initialShifts, onChange)` to mount the widget. Its `read()` method returns the current shifts by curve ID. The widget supports dragging curves and adjusting labeled sliders with the keyboard. A shift arrow and the dotted initial position show what moved. Students can label a coordinate using the two axis inputs. The data disclosure gives equations, plotted coordinates and any computed intersection. The live text describes the changed curves and equilibrium.

For a graded graph field, provide its model key and a rubric entry mapping every curve ID to a signed shift. Structural grading accepts any shift of the requested sign and requires unaffected curves to stay put. A point added in the free lab is exploratory. To test an exact equilibrium coordinate, include a numerical field with an explicit tolerance. The server retains the full response in the presentation's edition and calculates part credit from that snapshot.

Direction grids and table completions use row and column headers. Scenarios can combine fields. Multi-select awards the fraction of required selections earned after deducting one correct selection per false positive, with a floor of zero. Ordered responses use each entry once and award credit for each entry in its correct position. The response service withholds keys during a diagnostic and excludes these dependent parts from binary item calibration.
