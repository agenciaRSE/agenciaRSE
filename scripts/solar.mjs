// Torre de Hércules. Altura geométrica del centro del sol, en grados.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
export function solarScene(now = new Date()) {
  const {sin, cos, asin, PI} = Math;
  const rad = PI / 180;
  const latitude = 43.3859 * rad;
  const longitude = -8.4065;
  const year = now.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const duration = Date.UTC(year + 1, 0, 1) - start;
  const g = 2 * PI * (now - start - 43200000) / duration;
  const offset = 229.18 * (0.000075 + 0.001868*cos(g) - 0.032077*sin(g)
    - 0.014615*cos(2*g) - 0.040849*sin(2*g));
  const decl = 0.006918 - 0.399912*cos(g) + 0.070257*sin(g)
    - 0.006758*cos(2*g) + 0.000907*sin(2*g) - 0.002697*cos(3*g) + 0.00148*sin(3*g);
  const minutes = now.getUTCHours()*60 + now.getUTCMinutes() + now.getUTCSeconds()/60;
  const hourAngle = ((minutes + offset)/4 + longitude - 180) * rad;
  const elevation = asin(sin(latitude)*sin(decl) + cos(latitude)*cos(decl)*cos(hourAngle)) / rad;

  // Extendemos el crepúsculo hasta la hora dorada para mostrar la transición.
  if (elevation < -6) return "noche";
  if (elevation >= 6) return "dia";
  return hourAngle < 0 ? "amanecer" : "atardecer";
}
