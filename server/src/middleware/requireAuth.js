export function requireAuth(req, _res, next) {
  req.user = null;
  next();
}
