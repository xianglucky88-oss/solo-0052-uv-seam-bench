export function edges(faces) {
  const groups = new Map();
  for (const [face, item] of faces.entries()) {
    for (let corner = 0; corner < 3; corner++) {
      const next = (corner + 1) % 3;
      const ordered = item.vertices[corner] < item.vertices[next] ? [corner,next] : [next,corner];
      const ends = ordered.map(i => item.vertices[i]);
      const key = ends.join(':');
      const edge = {face, ends, points:ordered.map(i => item.uv[i])};
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(edge);
    }
  }
  return groups;
}
