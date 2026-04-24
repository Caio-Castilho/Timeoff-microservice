function __decorate(decorators, target, key, desc) {
  var c = arguments.length;
  var r = c < 3 ? target : desc === null ? (desc = Object.getOwnPropertyDescriptor(target, key)) : desc;
  var d;
  for (var i = decorators.length - 1; i >= 0; i--) {
    if ((d = decorators[i])) {
      r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    }
  }
  if (c > 3 && r) Object.defineProperty(target, key, r);
  return r;
}

function __param(paramIndex, decorator) {
  return function (target, key) {
    decorator(target, key, paramIndex);
  };
}

module.exports = {
  __decorate,
  __param,
};
