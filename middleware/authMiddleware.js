module.exports = {
  ensureAuth: function(req, res, next) {
    if (req.isAuthenticated()) return next();
    res.redirect("/login");
  },

  ensureRole: function(role) {
    const roles = Array.isArray(role) ? role : [role];
    return function(req, res, next) {
      if (req.user && roles.includes(req.user.role)) return next();
      res.redirect("/login");
    };
  }
};
