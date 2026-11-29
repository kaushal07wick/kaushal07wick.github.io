export function createSandBed(width, height, mask) {
  const levels = new Float32Array(width * height);
  const pixels = new Uint8Array(width * height * 4);
  function carve(cx, cy, radius, strength = .14, dx = 1, dy = 0) {
    const banks = [], cuts = [];
    let weightSum = 0, volume = 0;
    const length = Math.hypot(dx, dy) || 1;
    for (let y = Math.max(0, Math.floor(cy-radius*2)); y <= Math.min(height-1, Math.ceil(cy+radius*2)); y++) {
      for (let x = Math.max(0, Math.floor(cx-radius*2)); x <= Math.min(width-1, Math.ceil(cx+radius*2)); x++) {
        const i = y*width+x;
        if (!mask[i]) continue;
        const ox = x+.5-cx, oy = y+.5-cy, distance = Math.hypot(ox,oy)/radius;
        if (distance < .85) {
          const amount = Math.min(Math.max(0, levels[i]+.75), strength * Math.pow(1-distance*distance/(.85*.85),2));
          if (amount > 0) { cuts.push([i,amount]); volume += amount; }
        } else if (distance > 1 && distance < 1.85) {
          const side = Math.abs(ox*dy-oy*dx) / Math.max(radius*distance*length,.001);
          const weight = Math.exp(-Math.pow((distance-1.35)/.3,2)) * (.12+.88*side*side);
          banks.push([i,weight]); weightSum += weight;
        }
      }
    }
    if (!weightSum || !volume) return false;
    cuts.forEach(([i,amount]) => levels[i] -= amount);
    banks.forEach(([i,weight]) => levels[i] += volume*weight/weightSum);
    return true;
  }
  function settle() {
    let moved = 0;
    function exchange(a,b) {
      if (!mask[a] || !mask[b]) return;
      const difference = levels[a]-levels[b];
      if (Math.abs(difference) < .1202) return;
      const amount = (Math.abs(difference)-.12)*.22*Math.sign(difference);
      levels[a] -= amount; levels[b] += amount; moved += Math.abs(amount);
    }
    for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
      const i=y*width+x;
      if (x+1<width) exchange(i,i+1);
      if (y+1<height) exchange(i,i+width);
    }
    return moved > .0001;
  }
  function pack() {
    for (let i=0;i<levels.length;i++) {
      pixels[i*4] = Math.round(128+Math.max(-1.9,Math.min(1.9,levels[i]))*64);
      pixels[i*4+1] = mask[i] ? 255 : 0;
      pixels[i*4+3] = 255;
    }
    return pixels;
  }
  return {width,height,levels,carve,settle,pack};
}
