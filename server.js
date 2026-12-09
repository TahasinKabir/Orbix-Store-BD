'use strict';
// Local / Render / Railway / any Node host:  node server.js
const app = require('./app');
const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Orbix running on http://localhost:' + port));
