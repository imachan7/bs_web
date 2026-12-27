// smoke パート2112（共有画像は1枚ずつ順番に作る：同時に作るとメモリが足りず、対戦ごとサーバーが止まる）
import { assert, asyncPart } from "./helpers"
import { createImageQueue, ImageQueueFullError } from "../../server/src/deckOgImage"

asyncPart((async () => {
    const enqueue = createImageQueue<string>(3)
    let running = 0
    let most = 0
    let made = 0
    const job = (name: string) => async (): Promise<string> => {
        running++
        made++
        most = Math.max(most, running)
        await new Promise((r) => setTimeout(r, 5))
        running--
        if (name === "壊れた絵") throw new Error("失敗")
        return name
    }
    const a = enqueue("a", job("a"))
    const again = enqueue("a", job("a"))
    const broken = enqueue("b", job("壊れた絵")).catch(() => "失敗した")
    const c = enqueue("c", job("c"))
    const over = await enqueue("d", job("d")).then(() => "作った", (e) => (e instanceof ImageQueueFullError ? "断った" : "別の失敗"))
    assert(over === "断った", "並びが上限を超えたら作らずに断る")
    assert((await Promise.all([a, again, broken, c])).join() === "a,a,失敗した,c", "失敗した絵があっても、次の絵は作られる")
    assert(most === 1, `同時に作るのは1枚だけ（最大${most}枚）`)
    assert(made === 3, `同じデッキは1回しか作らない（${made}回）`)
    assert((await enqueue("d", job("d"))) === "d", "空けばまた作れる")
    console.log("すべてのチェックに合格しました 🎉（part2112）")
})())
