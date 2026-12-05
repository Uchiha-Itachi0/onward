import { loadConfig } from './config'
import { createApp } from './app'

const config = loadConfig()
const app = createApp(config)

app.server.listen(config.PORT, () => {
  console.info(`[onward] api on http://localhost:${config.PORT}  gemini=${config.GEMINI_API_KEY ? 'on' : 'off'}  demoClock=${config.DEMO_CLOCK ?? 'real IST'}`)
})

const shutdown = (signal: string) => {
  console.info(`[onward] ${signal}: shutting down`)
  app.stop()
  setTimeout(() => process.exit(0), 500).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
