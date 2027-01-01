// サーバーが起動できるかの検査（typecheck:ts の最後に動く）。
// ファイルが互いを読み込む輪は型検査では分からず、読み込む順番しだいで起動時だけ落ちる（2027-01-01、actions/index.ts → attackDeclaration.ts）。
// スモークは入口が違うので通ってしまう。空いているポートで起動し、待ち受けに入ったら合格
import { spawn } from "node:child_process"

const LIMIT_MS = 60_000
const child = spawn(process.execPath, ["--import", "tsx", "server/src/index.ts"], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
})
let out = ""
let done = false
const finish = (code: number, message: string): void => {
    if (done) return
    done = true
    clearTimeout(timer)
    console.log(message)
    child.kill()
    process.exitCode = code
}
const timer = setTimeout(() => finish(1, `サーバーが${LIMIT_MS / 1000}秒で待ち受けに入らなかった\n${out.slice(-2000)}`), LIMIT_MS)
const onData = (chunk: Buffer): void => {
    out += chunk.toString()
    if (out.includes("bs_web server:")) finish(0, "サーバーの起動：問題なし ✅")
}
child.stdout.on("data", onData)
child.stderr.on("data", onData)
child.on("exit", () => finish(1, `サーバーが起動できない（読み込みの輪など）\n${out.slice(-2000)}`))
