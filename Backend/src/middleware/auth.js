// Reserved for future JWT verification. No fake or hardcoded authentication is used.
// Add token verification and role/company authorization here when identity is introduced.
export function optionalUserContext(req, res, next) {
  req.user = null;
  next();
}
