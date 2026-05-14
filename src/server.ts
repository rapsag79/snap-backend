import app from './app.js'
import { config } from './config.js'

app.listen(config.port, () => {
  console.log(`Snap running on http://localhost:${config.port} [${config.env}]`)
})
