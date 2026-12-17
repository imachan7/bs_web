// Worker 用の data/loadBanlists の差し替え（scripts/build-ai-worker.mjs が束ねるときに入れ替える）。
// カードデータと同じく同期の XHR で GET /api/banlist を取る（Worker の中なので画面は止まらない）
import { banlistsFromApi, type Banlist } from "../../../shared/rules/regulation"

export function loadAllBanlists(): Banlist[] {
    const xhr = new XMLHttpRequest()
    // main.ts が Worker の URL に付けて渡した、版つきの禁止・制限データの URL（無ければ版なし）
    const url = new URLSearchParams(self.location?.search ?? "").get("banlist") ?? "/api/banlist"
    xhr.open("GET", url, false)
    xhr.send()
    if (xhr.status !== 200) throw new Error(`禁止・制限データを取得できませんでした（${xhr.status}）`)
    return banlistsFromApi(JSON.parse(xhr.responseText))
}
