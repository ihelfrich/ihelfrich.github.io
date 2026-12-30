import { Vector3 } from "three";

const goldenAngle = Math.PI * (3 - Math.sqrt(5));

export function seedEvidencePosition(index, count, hops, spacing) {
  if (!hops) return new Vector3();
  const elevation = 1 - 2 * (index + 0.5) / Math.max(1, count);
  const horizontal = Math.sqrt(Math.max(0, 1 - elevation * elevation));
  const angle = index * goldenAngle;
  const distance = Math.min(3.3, hops) * spacing;
  return new Vector3(Math.cos(angle) * horizontal, elevation, Math.sin(angle) * horizontal)
    .multiplyScalar(distance);
}

export function settleEvidenceSpace(nodes, links, spacing, iterations = 1) {
  const delta = new Vector3();
  const acceleration = nodes.map(() => new Vector3());
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    for (const [index, node] of nodes.entries()) {
      const currentRadius = node.position.length();
      const shellRadius = Math.min(3.3, node.hops) * spacing;
      acceleration[index].copy(node.position);
      acceleration[index].multiplyScalar(currentRadius
        ? (shellRadius - currentRadius) * (node.hops === 0 ? 0.21 : 0.051) / currentRadius : 0);
    }
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        delta.subVectors(nodes[i].position, nodes[j].position);
        if (delta.lengthSq() < 0.01) delta.set(0.1, -0.1, 0.07);
        const squared = delta.lengthSq();
        const repulsion = 2860 / (squared + 95) + Math.max(0, 30 - Math.sqrt(squared)) * 0.38;
        delta.normalize().multiplyScalar(repulsion);
        acceleration[i].add(delta);
        acceleration[j].sub(delta);
      }
    }
    for (const { source, target } of links) {
      delta.subVectors(target.position, source.position);
      const distance = delta.length();
      if (distance > 0.1) {
        delta.multiplyScalar((distance - spacing * 0.88) * 0.038 / distance);
        acceleration[source.index].add(delta);
        acceleration[target.index].sub(delta);
      }
    }
    for (const [index, node] of nodes.entries()) {
      if (node.held) continue;
      node.velocity.add(acceleration[index]).multiplyScalar(0.72).clampLength(0, 17);
      node.position.add(node.velocity);
    }
  }
}
