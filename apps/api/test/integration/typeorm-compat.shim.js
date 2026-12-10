// Reemplazo CJS de @nestjs/typeorm/dist/common/typeorm-compat.js para Jest:
// el original usa `import.meta`, que no se puede transpilar a CommonJS.
const typeorm = require('typeorm');
exports.Connection = typeorm.Connection;
exports.AbstractRepository = typeorm.AbstractRepository;
