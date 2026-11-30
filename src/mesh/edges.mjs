export function edges(faces) {
  const groups = new Map();
  for (const [faceIndex, item] of faces.entries()) {
    const corners = item.vertices.length;
    for (let corner = 0; corner < corners; corner++) {
      const next = (corner + 1) % corners;
      const ordered = item.vertices[corner] < item.vertices[next] ? [corner,next] : [next,corner];
      const key = ordered.map(i => item.vertices[i]).join(':');
      const edge = {face:faceIndex, points:ordered.map(i => item.uv[i])};
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(edge);
    }
  }
  return groups;
}
