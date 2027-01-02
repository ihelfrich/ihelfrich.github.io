import { select } from "d3";
import { PerspectiveCamera, Plane, Quaternion, Raycaster, Vector2, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { stateNames } from "../lib/cuba-evidence.mjs";
import { seedEvidencePosition, settleEvidenceSpace } from "../lib/cuba-evidence-space.mjs";

function arc(link) {
  const { source, target, bend } = link;
  const dx = target.screenX - source.screenX;
  const dy = target.screenY - source.screenY;
  const length = Math.hypot(dx, dy) || 1;
  const start = Math.min(0.4, (source.screenRadius + 2) / length);
  const end = Math.min(0.4, (target.screenRadius + 5) / length);
  const x0 = source.screenX + dx * start;
  const y0 = source.screenY + dy * start;
  const x1 = target.screenX - dx * end;
  const y1 = target.screenY - dy * end;
  const cx = (x0 + x1) / 2 - bend * dy / length;
  const cy = (y0 + y1) / 2 + bend * dx / length;
  return `M${x0},${y0} Q${cx},${cy} ${x1},${y1}`;
}

export function mountEvidenceGraph(svg, { selectEntity, selectEdge }) {
  const root = select(svg).classed("ce-spotlight", true);
  const coarse = matchMedia("(pointer: coarse)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const camera = new PerspectiveCamera(36, 1, 5, 4000);
  const homeAngle = new Vector3(0.46, 0.62, 1).normalize();
  const overheadAngle = new Vector3(0, 1, 0.10).normalize();
  const scratch = new Vector3();
  const cameraDirection = new Vector3();
  const bounds = new Vector3();
  const dragPlane = new Plane();
  const ray = new Raycaster();
  const pointer = new Vector2();
  const hit = new Vector3();
  const positions = new Map();
  const orientationButton = svg.parentElement.querySelector("[data-ce-overhead]");
  const orientation = orientationButton.querySelector("[data-ce-orientation]");
  const orientationLabel = orientationButton.querySelector("[data-ce-orientation-label]");
  const compassBack = orientation.querySelector(".ce-orientation-back");
  const compassFront = orientation.querySelector(".ce-orientation-front");
  const cameraInverse = new Quaternion();
  const cube = Array.from({ length: 8 }, (_, index) => new Vector3(
    index & 1 ? 1 : -1, index & 2 ? 1 : -1, index & 4 ? 1 : -1));
  const cubeProjection = cube.map(() => new Vector3());
  const cubeEdges = cube.flatMap((_, index) => [1, 2, 4]
    .filter((bit) => !(index & bit)).map((bit) => [index, index | bit]));
  let compassAngle = "";
  let savedView = null;
  let activeDrag = null;
  const touchPointers = new Set();
  let touchTap = null;
  let ignoreClickUntil = 0;
  let width = 0;
  let height = 0;
  let spacing = 78;
  let layoutKey = "";
  let nodes = [];
  let links = [];
  let springs = [];
  let paused = reduced.matches;
  let frame = 0;
  let remaining = 0;
  let motionListener = null;
  let selection = "";
  let otherEndpoint = "";
  let focusLink = null;
  let guideRadius = 0;
  let depthOrder = "";
  camera.position.copy(homeAngle).multiplyScalar(470);
  camera.lookAt(0, 0, 0);

  // Keep wheel scrolling available through the page. The stage owns pinch and orbit gestures.
  svg.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) event.stopImmediatePropagation();
  }, { capture: true });
  const orbit = new OrbitControls(camera, svg);
  orbit.enableDamping = false;
  orbit.rotateSpeed = 0.72;
  orbit.zoomSpeed = 0.9;
  orbit.minDistance = 120;
  orbit.maxDistance = 2200;
  orbit.minPolarAngle = 0.085;
  orbit.maxPolarAngle = Math.PI - 0.085;
  orbit.update();

  const defs = root.append("defs");
  defs.append("linearGradient").attr("id", "ce-ground-wash")
    .attr("x1", 0).attr("x2", 0).attr("y1", 0).attr("y2", 1)
    .selectAll("stop").data([[0, 0.01], [0.55, 0.05], [1, 0.18]]).join("stop")
    .attr("offset", ([offset]) => offset)
    .style("stop-color", "var(--cuba-guide)").attr("stop-opacity", ([, opacity]) => opacity);
  defs.append("linearGradient").attr("id", "ce-rim-wash")
    .selectAll("stop").data([[0, 0.04], [0.5, 0.42], [1, 0.04]]).join("stop")
    .attr("offset", ([offset]) => offset)
    .style("stop-color", "var(--cuba-guide)").attr("stop-opacity", ([, opacity]) => opacity);
  defs.append("radialGradient").attr("id", "ce-focus-wash")
    .selectAll("stop").data([[0, 0.24], [0.42, 0.11], [1, 0]]).join("stop")
    .attr("offset", ([offset]) => offset)
    .style("stop-color", "var(--ce-light, transparent)")
    .attr("stop-opacity", ([, opacity]) => opacity);
  for (const [key, colors] of [
    ["neutral", ["var(--cuba-node-highlight)", "var(--cuba-node-mid)", "var(--cuba-node-shadow)"]],
    ["selected", ["var(--cuba-selected-highlight)", "var(--cuba-selection)", "var(--cuba-selected-shadow)"]],
  ]) {
    defs.append("radialGradient").attr("id", `ce-node-${key}`)
      .attr("cx", "35%").attr("cy", "29%").attr("r", "72%")
      .selectAll("stop").data(colors).join("stop")
      .attr("offset", (_, index) => ["0%", "58%", "100%"][index])
      .style("stop-color", (color) => color);
  }
  for (const status of [...Object.keys(stateNames), "context"]) {
    defs.append("marker").attr("id", `ce-arrow-${status}`)
      .attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
      .attr("markerUnits", "userSpaceOnUse").attr("markerWidth", 9).attr("markerHeight", 9)
      .attr("orient", "auto")
      .append("path").attr("d", "M0 0L10 5L0 10Z")
      .attr("class", "ce-arrow").attr("data-state", status);
  }
  const field = root.append("g");
  const focusLight = field.append("circle").attr("class", "ce-focus-light")
    .attr("fill", "url(#ce-focus-wash)").attr("aria-hidden", "true");
  const rings = field.append("g").attr("class", "ce-rings").attr("aria-hidden", "true");
  const rim = rings.append("path").attr("class", "ce-orbit-rim");
  const floor = rings.append("path").attr("class", "ce-orbit-floor");
  const grid = rings.append("path").attr("class", "ce-orbit-grid");
  const ticks = rings.append("path").attr("class", "ce-orbit-ticks");
  const groundMarks = rings.append("g").attr("class", "ce-ground-marks");
  const edgeLayer = field.append("g").attr("aria-hidden", "true");
  const nodeLayer = field.append("g");
  let highlightedStatus = "";
  let edgeMarks = edgeLayer.selectAll(".ce-edge-group");
  let nodeMarks = nodeLayer.selectAll(".ce-node");

  function project(position, result) {
    const screen = scratch.copy(position).project(camera);
    result.screenX = (screen.x + 1) * width / 2;
    result.screenY = (1 - screen.y) * height / 2;
  }

  function ringPath({ radius, axis, side, elevation = 0, reverse = false }) {
    const segments = [];
    const projection = {};
    const facing = Math.atan2(axis === "upright" ? -cameraDirection.y : -cameraDirection.z,
      -cameraDirection.x);
    const start = facing + (side === "front" ? -0.5 : 0.5) * Math.PI;
    for (let i = 0; i <= 28; i += 1) {
      const angle = start + i * Math.PI / 28;
      const a = radius * Math.cos(angle);
      const b = radius * Math.sin(angle);
      bounds.set(a, axis === "upright" ? b : elevation, axis === "upright" ? 0 : b);
      project(bounds, projection);
      segments.push(`${projection.screenX.toFixed(1)},${projection.screenY.toFixed(1)}`);
    }
    if (reverse) segments.reverse();
    return "M" + segments.join("L");
  }

  function tickPath(radius) {
    const start = {};
    const end = {};
    const segments = [];
    for (let tick = 0; tick < 36; tick += 1) {
      const angle = tick * Math.PI / 18;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const inset = tick % 3 === 0 ? 9 : 4;
      project(bounds.set(x * (radius - inset), 0, z * (radius - inset)), start);
      project(bounds.set(x * radius, 0, z * radius), end);
      segments.push(`M${start.screenX.toFixed(1)},${start.screenY.toFixed(1)}L${end.screenX.toFixed(1)},${end.screenY.toFixed(1)}`);
    }
    return segments.join("");
  }

  function gridPath(radius) {
    const origin = {};
    const end = {};
    project(bounds.set(0, 0, 0), origin);
    const center = `${origin.screenX.toFixed(1)},${origin.screenY.toFixed(1)}`;
    const spokes = [];
    for (let bearing = 0; bearing < 12; bearing += 1) {
      const angle = bearing * Math.PI / 6;
      project(bounds.set(radius * Math.cos(angle), 0, radius * Math.sin(angle)), end);
      spokes.push(`M${center}L${end.screenX.toFixed(1)},${end.screenY.toFixed(1)}`);
    }
    return spokes.join("");
  }

  function priority(node) {
    return node.id === selection ? 2 : Number(node.id === otherEndpoint);
  }

  function drawOrientation() {
    const angle = camera.quaternion.toArray().map((value) => value.toFixed(4)).join(",");
    if (angle === compassAngle) return;
    compassAngle = angle;
    cameraInverse.copy(camera.quaternion).invert();
    cube.forEach((corner, index) => cubeProjection[index].copy(corner).applyQuaternion(cameraInverse));
    const paths = { back: [], front: [] };
    for (const [from, to] of cubeEdges) {
      const a = cubeProjection[from];
      const b = cubeProjection[to];
      const side = a.z + b.z < -0.01 ? "back" : "front";
      paths[side].push(`M${(16 + 8 * a.x).toFixed(1)},${(16 - 8 * a.y).toFixed(1)}L${(16 + 8 * b.x).toFixed(1)},${(16 - 8 * b.y).toFixed(1)}`);
    }
    compassBack.setAttribute("d", paths.back.join(""));
    compassFront.setAttribute("d", paths.front.join(""));
  }

  function draw() {
    camera.updateMatrixWorld();
    camera.getWorldDirection(cameraDirection);
    drawOrientation();
    if (savedView && cameraDirection.y > -0.98) setSavedView(null);
    const targetDistance = camera.position.distanceTo(orbit.target);
    svg.dataset.distance = targetDistance.toFixed(3);
    for (const node of nodes) {
      project(node.position, node);
      node.depth = bounds.subVectors(node.position, camera.position).dot(cameraDirection);
      const ratio = targetDistance / Math.max(55, node.depth);
      node.screenRadius = node.radius * Math.max(0.53, Math.min(1.72, ratio ** 1.25));
      node.screenOpacity = Math.max(0.48, Math.min(1, 0.84 + (ratio - 1) * 1.35));
    }
    if (focusLink) {
      const { source, target } = focusLink;
      focusLight
        .attr("cx", (source.screenX + target.screenX) / 2)
        .attr("cy", (source.screenY + target.screenY) / 2)
        .attr("r", Math.min(134, Math.max(55, Math.hypot(
          source.screenX - target.screenX, source.screenY - target.screenY) * 0.9)));
    } else {
      focusLight.attr("r", 0);
    }

    rings.selectAll(".ce-orbit-ring").attr("d", ringPath);
    if (guideRadius) {
      const front = ringPath({ radius: guideRadius, axis: "ground", side: "front" });
      const back = ringPath({ radius: guideRadius, axis: "ground", side: "back" });
      const lowerRim = ringPath({
        radius: guideRadius, axis: "ground", side: "front", elevation: -5, reverse: true,
      });
      floor.attr("d", front + "L" + back.slice(1) + "Z");
      rim.attr("d", cameraDirection.y < 0 ? front + "L" + lowerRim.slice(1) + "Z" : null);
    } else {
      floor.attr("d", null);
      rim.attr("d", null);
    }
    ticks.attr("d", guideRadius ? tickPath(guideRadius) : null);
    grid.attr("d", guideRadius ? gridPath(guideRadius) : null);
    const projections = nodes.filter((node) => priority(node) && Math.abs(node.position.y) > 2)
      .map((node) => {
        const groundPoint = {};
        project(bounds.set(node.position.x, 0, node.position.z), groundPoint);
        return { node, groundPoint };
      });
    groundMarks.selectAll("g").data(projections, ({ node }) => node.id).join((enter) => {
      const marker = enter.append("g");
      marker.append("line");
      marker.append("circle").attr("r", 2.7);
      return marker;
    }).each(function ({ node, groundPoint }) {
      const mark = select(this);
      mark.select("line").attr("x1", node.screenX).attr("y1", node.screenY)
        .attr("x2", groundPoint.screenX).attr("y2", groundPoint.screenY);
      mark.select("circle").attr("cx", groundPoint.screenX).attr("cy", groundPoint.screenY);
    });
    edgeMarks.selectAll("path").attr("d", arc);
    edgeMarks.attr("opacity", (edge) => Math.min(edge.source.screenOpacity, edge.target.screenOpacity));
    nodeMarks.attr("transform", (node) => `translate(${node.screenX},${node.screenY})`)
      .attr("opacity", (node) => node.id === selection || node.id === otherEndpoint ? 1 : node.screenOpacity)
      .attr("data-depth", (node) => node.depth.toFixed(2));
    nodeMarks.select(".ce-node-dot").attr("r", (node) => node.screenRadius);
    nodeMarks.select(".ce-node-halo").attr("r", (node) => node.screenRadius + 7);
    nodeMarks.select(".ce-node-target").attr("r", (node) => Math.max(coarse.matches ? 22 : 15, node.screenRadius + 5));
    nodeMarks.select(".ce-node-key").attr("d", ({ screenRadius }) => {
      const a = screenRadius + 9;
      const b = screenRadius + 5;
      return `M${-a},${-b}V${-a}H${-b} M${b},${-a}H${a}V${-b} M${a},${b}V${a}H${b} M${-b},${a}H${-a}V${b}`;
    });

    // Keep closer nodes above distant nodes, with keyboard focus protected during reordering.
    if (!document.activeElement?.closest?.(".ce-node") && !activeDrag && !touchPointers.size) {
      const compareDepth = (a, b) => priority(a) - priority(b) || b.depth - a.depth || a.index - b.index;
      const order = [...nodes].sort(compareDepth).map(({ id }) => id).join("|");
      if (order !== depthOrder) {
        nodeMarks.sort(compareDepth);
        depthOrder = order;
      }
    }

    const labels = [];
    const focused = root.classed("ce-spotlight") && Boolean(otherEndpoint);
    const labelBudget = width < 500 ? (focused ? 3 : 7) : (focused ? 6 : 13);
    const candidates = [...nodes].sort((a, b) => priority(b) - priority(a) || a.hops - b.hops || b.degree - a.degree);
    for (const node of candidates) {
      const preferredSide = node.screenX > width * 0.56 ? -1 : 1;
      const isFocus = priority(node) > 0;
      const sides = [preferredSide, -preferredSide];
      const alternatives = isFocus
        ? [[0, sides], [-24, [0, ...sides]], [24, [0, ...sides]], [-44, [0]], [44, [0]]]
        : [[0, sides]];
      const placements = alternatives.flatMap(([dy, anchors]) => anchors.map((side) => {
        const offset = side * (node.screenRadius + (isFocus ? 15 : 7));
        const left = node.screenX + offset - (1 - side) * node.labelWidth / 2;
        const pad = isFocus ? 6 : 0;
        return { side, offset, dy, left: left - pad, right: left + node.labelWidth + pad, y: node.screenY + dy };
      }));
      const inBounds = ({ left, right, y }) => left >= 5 && right <= width - 5 && y >= 10 && y <= height - 9;
      const clearOfLabels = ({ left, right, y }) => inBounds({ left, right, y }) &&
        !labels.some((other) => Math.abs(other.y - y) < 17 && left < other.right + 7 && right > other.left - 7);
      const clear = ({ left, right, y }) => clearOfLabels({ left, right, y }) &&
        !nodes.some((other) => other !== node && Math.abs(other.screenY - y) < other.screenRadius + 5 &&
          left < other.screenX + other.screenRadius + 3 && right > other.screenX - other.screenRadius - 3);
      // When the graph is dense, protect the two marked endpoints before
      // sacrificing the label. A label across the other endpoint hides the link.
      const clearsEndpoints = (box) => clearOfLabels(box) && !nodes.some((other) =>
        other !== node && priority(other) && Math.abs(other.screenY - box.y) < other.screenRadius + 11 &&
        box.left < other.screenX + other.screenRadius + 3 && box.right > other.screenX - other.screenRadius - 3);
      const placement = placements.find(clear) ??
        (isFocus ? placements.find(clearsEndpoints) ?? placements.find(clearOfLabels) : undefined);
      node.labelVisible = Boolean(placement && (priority(node) ||
        (labels.length < labelBudget && (node.hops === 1 || node.degree >= 4))));
      node.labelPlacement = placement ?? placements[0];
      if (node.labelVisible) labels.push(placement);
    }
    nodeMarks.select("text").attr("text-anchor", (node) => ["end", "middle", "start"][node.labelPlacement.side + 1])
      .attr("x", (node) => node.labelPlacement.offset)
      .attr("y", (node) => node.labelPlacement.dy + 4)
      .classed("ce-secondary-label", (node) => !node.labelVisible);
    nodeMarks.select(".ce-node-label-plate")
      .attr("x", (node) => node.labelPlacement.left - node.screenX)
      .attr("y", (node) => node.labelPlacement.dy - 10)
      .attr("width", (node) => node.labelPlacement.right - node.labelPlacement.left)
      .classed("is-visible", (node) => node.labelVisible && priority(node) > 0);
    nodeMarks.select(".ce-label-leader")
      .attr("x2", (node) => node.labelPlacement.offset - node.labelPlacement.side * 6)
      .attr("y2", (node) => {
        const { side, dy } = node.labelPlacement;
        return side === 0 ? dy - Math.sign(dy) * 10 : dy;
      })
      .classed("is-visible", (node) => node.labelVisible && (priority(node) > 0 || node.labelPlacement.dy !== 0));
  }

  function placeCamera(distance, direction) {
    const clamped = Math.min(orbit.maxDistance, Math.max(orbit.minDistance, distance));
    camera.position.copy(orbit.target).addScaledVector(direction, clamped);
    orbit.update();
    draw();
  }

  function frameView(viewAngle) {
    const center = nodes[0]?.position ?? new Vector3();
    const direction = viewAngle ?? camera.position.clone().sub(orbit.target).normalize();
    orbit.target.copy(center);
    // Fit the projected positions, including each dot's pixel radius. A sphere
    // around the layout wastes the sides of wide screens and can clip near dots.
    const right = new Vector3().crossVectors(camera.up, direction).normalize();
    const up = new Vector3().crossVectors(direction, right);
    const focalLength = height / (2 * Math.tan(camera.fov * Math.PI / 360));
    let distance = spacing * 1.2 / Math.sin(camera.fov * Math.PI / 360);
    for (const node of nodes) {
      const relative = scratch.subVectors(node.position, center);
      const pad = node.radius * 1.72 + 5;
      distance = Math.max(distance, relative.dot(direction) + focalLength * Math.max(
        Math.abs(relative.dot(right)) / (width / 2 - pad),
        Math.abs(relative.dot(up)) / (height / 2 - pad),
      ));
    }
    placeCamera(distance, direction);
  }

  function setSavedView(view) {
    savedView = view;
    const label = view ? "Return to previous view" : "View from above";
    orientationButton.setAttribute("aria-label", label);
    orientationButton.title = label;
    orientationLabel.textContent = view ? "Return" : "Above";
  }

  function toggleOverhead() {
    if (savedView) {
      const { direction, distance } = savedView;
      setSavedView(null);
      placeCamera(distance, direction);
      return;
    }
    const offset = camera.position.clone().sub(orbit.target);
    const distance = offset.length();
    setSavedView({ direction: offset.normalize(), distance });
    placeCamera(distance, overheadAngle);
  }

  function zoom(factor) {
    const direction = camera.position.clone().sub(orbit.target);
    placeCamera(direction.length() / factor, direction.normalize());
  }

  function animate() {
    frame = 0;
    if (!paused && remaining > 0 && nodes.length) {
      settleEvidenceSpace(nodes, springs, spacing, 2);
      remaining -= 1;
      draw();
      frame = requestAnimationFrame(animate);
    }
  }

  function wake(ticks) {
    if (paused || !nodes.length) return;
    remaining = Math.max(remaining, ticks);
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function resize() {
    const nextWidth = Math.max(200, svg.clientWidth);
    const nextHeight = Math.max(200, svg.clientHeight);
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    root.attr("viewBox", `0 0 ${width} ${height}`);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    frameView();
  }

  orbit.addEventListener("change", draw);
  let resizeFrame = 0;
  const sizeObserver = new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      resize();
    });
  });
  sizeObserver.observe(svg);
  resize();

  function pointOnDragPlane(event) {
    const box = svg.getBoundingClientRect();
    pointer.set((event.clientX - box.x) / box.width * 2 - 1,
      1 - (event.clientY - box.y) / box.height * 2);
    ray.setFromCamera(pointer, camera);
    return ray.ray.intersectPlane(dragPlane, hit);
  }

  function startNodeDrag(event, node) {
    if (event.pointerType === "touch" || event.button !== 0 || activeDrag) return;
    event.stopPropagation();
    svg.setPointerCapture(event.pointerId);
    dragPlane.setFromNormalAndCoplanarPoint(cameraDirection, node.position);
    const point = pointOnDragPlane(event);
    activeDrag = { node, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
      offset: point ? node.position.clone().sub(point) : new Vector3() };
    node.held = true;
    node.velocity.set(0, 0, 0);
  }

  // Touch drags and pinches can start on marks. A stationary single touch selects its starting mark.
  svg.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    touchPointers.add(event.pointerId);
    const mark = event.target.closest(".ce-node, .ce-edge-hit");
    touchTap = touchPointers.size === 1 && mark
      ? { id: event.pointerId, mark, x: event.clientX, y: event.clientY } : null;
  }, true);
  svg.addEventListener("pointermove", (event) => {
    if (event.pointerId === touchTap?.id &&
        Math.hypot(event.clientX - touchTap.x, event.clientY - touchTap.y) >= 7) touchTap = null;
  }, true);
  function finishTouch(event) {
    if (event.pointerType !== "touch") return;
    touchPointers.delete(event.pointerId);
    const tap = touchTap;
    touchTap = null;
    ignoreClickUntil = performance.now() + 250;
    if (event.type !== "pointerup" || tap?.id !== event.pointerId || !tap.mark.isConnected) return;
    const { id } = select(tap.mark).datum();
    if (tap.mark.matches(".ce-node")) selectEntity(id);
    else selectEdge(id);
  }
  svg.addEventListener("pointerup", finishTouch, true);
  svg.addEventListener("pointercancel", finishTouch, true);

  svg.addEventListener("pointermove", (event) => {
    if (!activeDrag || activeDrag.id !== event.pointerId) return;
    if (!activeDrag.moved && Math.hypot(event.clientX - activeDrag.x, event.clientY - activeDrag.y) < 4) return;
    activeDrag.moved = true;
    const point = pointOnDragPlane(event);
    if (!point) return;
    activeDrag.node.position.copy(point).add(activeDrag.offset);
    draw();
    wake(32);
  });

  function finishNodeDrag(event, clicked) {
    if (!activeDrag || activeDrag.id !== event.pointerId) return;
    const { node, moved } = activeDrag;
    activeDrag = null;
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    node.held = false;
    if (moved) { ignoreClickUntil = performance.now() + 250; wake(37); }
    else if (clicked) selectEntity(node.id);
  }
  svg.addEventListener("pointerup", (event) => finishNodeDrag(event, true));
  svg.addEventListener("pointercancel", (event) => finishNodeDrag(event, false));
  svg.addEventListener("lostpointercapture", (event) => finishNodeDrag(event, false));
  svg.addEventListener("keydown", (event) => {
    if (event.target !== svg) return;
    if (event.key === "Home") {
      event.preventDefault();
      frameView(homeAngle);
      return;
    }
    if (event.key === "+" || event.key === "-") {
      event.preventDefault();
      zoom(event.key === "+" ? 1.2 : 1 / 1.2);
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const vector = camera.position.clone().sub(orbit.target);
    const distance = vector.length();
    const azimuth = Math.atan2(vector.x, vector.z) +
      (event.key === "ArrowLeft" ? -0.14 : event.key === "ArrowRight" ? 0.14 : 0);
    const elevation = Math.max(-1.45, Math.min(1.45, Math.asin(vector.y / distance) +
      (event.key === "ArrowUp" ? 0.13 : event.key === "ArrowDown" ? -0.13 : 0)));
    placeCamera(distance, vector.set(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation),
      Math.cos(elevation) * Math.cos(azimuth)));
  });

  function update(graph, selectedEntity, selectedEdge, pathIds = new Set()) {
    selection = selectedEntity;
    focusLink = null;
    const key = [graph.focusId, ...graph.edges.map(({ id }) => id)].join("|");
    if (key !== layoutKey) {
      layoutKey = key;
      depthOrder = "";
      for (const node of nodes) positions.set(node.id, node.position.clone());
      const byId = new Map();
      const shellSizes = new Map();
      const shellIndices = new Map();
      for (const { hops } of graph.nodes) shellSizes.set(hops, (shellSizes.get(hops) ?? 0) + 1);
      nodes = graph.nodes.map((node, index) => {
        const prior = positions.get(node.id);
        const shellIndex = shellIndices.get(node.hops) ?? 0;
        shellIndices.set(node.hops, shellIndex + 1);
        const position = node.hops === 0 ? new Vector3()
          : prior && prior.length() > 1 ? prior.clone()
          : seedEvidencePosition(shellIndex, shellSizes.get(node.hops), node.hops, spacing);
        const next = { ...node, position, index, velocity: new Vector3(),
          radius: node.hops === 0 ? 11 : 5.9 + Math.min(3.5, node.degree / 5) };
        byId.set(node.id, next);
        return next;
      });
      const grouped = new Map();
      for (const edge of graph.edges) {
        const endpoints = [edge.from, edge.to].sort().join("|");
        const group = grouped.get(endpoints) ?? [];
        group.push(edge);
        grouped.set(endpoints, group);
      }
      links = [...grouped.values()].flatMap((group) => group.map((edge, index) => ({
        ...edge, source: byId.get(edge.from), target: byId.get(edge.to),
        bend: (index - (group.length - 1) / 2) * 20 * (edge.from < edge.to ? 1 : -1),
      })));
      springs = [...grouped.values()].map(([{ from, to }]) => ({ source: byId.get(from), target: byId.get(to) }));
      const levels = Math.min(3, Math.max(0, ...nodes.map(({ hops }) => hops)));
      guideRadius = levels * spacing;
      const ringPaths = Array.from({ length: levels }, (_, i) => ({ radius: spacing * (i + 1), axis: "ground" }));
      if (levels) ringPaths.push({ radius: spacing, axis: "upright" });
      rings.selectAll(".ce-orbit-ring").data(ringPaths.flatMap((ring) =>
        ["back", "front"].map((side) => ({ ...ring, side })))).join("path")
        .attr("class", "ce-orbit-ring")
        .attr("data-axis", ({ axis }) => axis).attr("data-side", ({ side }) => side);

      edgeMarks = edgeLayer.selectAll(".ce-edge-group").data(links, ({ id }) => id).join((enter) => {
        const group = enter.append("g").attr("class", "ce-edge-group");
        group.append("path").attr("class", "ce-edge-underlay");
        group.append("path").attr("class", "ce-edge-visible");
        group.append("path").attr("class", "ce-edge-hit");
        group.append("title");
        return group;
      });
      edgeMarks.select(".ce-edge-visible").attr("data-state", ({ state }) => state);
      edgeMarks.select(".ce-edge-hit").on("pointerdown", (event) => {
        if (event.pointerType !== "touch") event.stopPropagation();
      })
        .on("click", (event, link) => {
          event.stopPropagation();
          if (performance.now() > ignoreClickUntil) selectEdge(link.id);
        });
      edgeMarks.select("title").text((link) => `${link.fromName} → ${link.toName}. ${link.relation}`);

      nodeMarks = nodeLayer.selectAll(".ce-node").data(nodes, ({ id }) => id).join((enter) => {
        const group = enter.append("g").attr("class", "ce-node").attr("tabindex", 0).attr("role", "button");
        group.append("line").attr("class", "ce-label-leader");
        group.append("circle").attr("class", "ce-node-target");
        group.append("circle").attr("class", "ce-node-halo");
        group.append("circle").attr("class", "ce-node-dot");
        group.append("path").attr("class", "ce-node-key").attr("pointer-events", "none");
        group.append("rect").attr("class", "ce-node-label-plate").attr("rx", 3).attr("height", 20);
        group.append("text");
        group.append("title");
        return group;
      }).attr("data-entity", ({ id }) => id).attr("aria-label", ({ label }) => label);
      nodeMarks.select("text").text(({ label }) => label).each(function (node) {
        node.labelWidth = this.getComputedTextLength() || node.label.length * 6;
      });
      nodeMarks.select("title").text(({ label }) => label);
      nodeMarks.on("pointerdown", startNodeDrag)
        .on("click", (event, node) => {
          if (event.detail === 0 && performance.now() > ignoreClickUntil) selectEntity(node.id);
        })
        .on("keydown", (event, node) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            selectEntity(node.id);
          }
        });
      settleEvidenceSpace(nodes, springs, spacing, paused ? 115 : 58);
      frameView();
      wake(38);
    }
    const onPath = new Set();
    for (const link of links) {
      if (pathIds.has(link.id)) {
        onPath.add(link.from);
        onPath.add(link.to);
      }
    }
    focusLink = links.find(({ id, from, to }) => id === selectedEdge && (from === selection || to === selection)) ?? null;
    root.attr("data-ce-focus-state", focusLink?.state ?? null);
    otherEndpoint = focusLink ? (focusLink.from === selection ? focusLink.to : focusLink.from) : "";
    root.classed("has-ce-path", onPath.size > 0);
    nodeMarks.classed("is-selected", ({ id }) => id === selectedEntity)
      .classed("is-endpoint", ({ id }) => id === otherEndpoint)
      .classed("is-on-path", ({ id }) => onPath.has(id))
      .classed("is-context", ({ id, hops }) =>
        id !== selectedEntity && id !== otherEndpoint && !onPath.has(id) && (onPath.size > 0 || hops > 1))
      .attr("aria-pressed", ({ id }) => String(id === selectedEntity));
    edgeMarks.classed("is-selected", ({ id }) => id === selectedEdge)
      .classed("is-path", ({ id }) => pathIds.has(id))
      .classed("is-context", ({ id, from, to }) => {
        if (id === selectedEdge || pathIds.has(id)) return false;
        return onPath.size > 0 || Boolean(focusLink) || (from !== selectedEntity && to !== selectedEntity);
      });
    edgeMarks.select(".ce-edge-visible").attr("marker-end", ({ state }) => `url(#ce-arrow-${state})`);
    highlightStatus(highlightedStatus);
    edgeMarks.order().filter(({ id }) => id === selectedEdge || pathIds.has(id)).raise();
    draw();
  }

  function highlightStatus(status) {
    highlightedStatus = status;
    const matchingEntities = new Set();
    for (const link of links) {
      if (link.state === status) {
        matchingEntities.add(link.from);
        matchingEntities.add(link.to);
      }
    }
    root.attr("data-ce-status-lens", status || null);
    nodeMarks.classed("is-category-match", ({ id }) => matchingEntities.has(id))
      .classed("is-category-context", ({ id }) => Boolean(status) && !matchingEntities.has(id));
    edgeMarks.classed("is-category-match", (link) => status === link.state)
      .classed("is-category-context", (link) => Boolean(status) && status !== link.state);
  }

  function setMotion(value) {
    paused = value;
    if (paused && frame) { cancelAnimationFrame(frame); frame = 0; }
    if (!paused) wake(30);
    motionListener?.(paused);
  }

  reduced.addEventListener("change", ({ matches }) => setMotion(matches));
  return {
    update, zoom, resize, setMotion, highlightStatus,
    setSpotlight(active) {
      root.classed("ce-spotlight", active);
      draw();
    },
    fit() {
      setSavedView(null);
      frameView(homeAngle);
    },
    overhead: toggleOverhead,
    onMotion: (callback) => {
      motionListener = callback;
      motionListener(paused);
    },
  };
}
