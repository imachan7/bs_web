// 《神託》の設定（自動／毎回聞く）のボタンと、サーバーへの送信。決まりは docs/design/GRANDWALKER.md §11
import type { GameAction, GameView } from "../../../server/src/type"
import { tr } from "../../../shared/i18n"
import type { OracleMode } from "../../../server/src/types/playerState"

const KEY = "bs_oracle_mode"

// 保存できない環境（プライベートモード等）では、このタブの間だけ覚える
function load(): OracleMode {
    try {
        return localStorage.getItem(KEY) === "ask" ? "ask" : "auto"
    } catch {
        return "auto"
    }
}

let mode: OracleMode = "auto"
// 今の対戦の、今の接続に設定を送ってあるか
let synced = false
let post: (action: GameAction) => void = () => {}

function renderLabel(btn: HTMLElement): void {
    btn.textContent = mode === "ask" ? tr`神託：毎回聞く` : tr`神託：自動`
    btn.title = mode === "ask"
        ? tr`毎回聞く：《神託》の対象を召喚/煌臨するたびに、コアを置くかを選びます。\nクリックで「自動」に切り替え`
        : tr`自動：《神託》の対象を召喚/煌臨したら、聞かずにコアを置きます。\nクリックで「毎回聞く」に切り替え`
}

export function installOracleMode(btn: HTMLElement, send: (action: GameAction) => void): void {
    post = send
    mode = load()
    renderLabel(btn)
    btn.addEventListener("click", () => {
        mode = mode === "auto" ? "ask" : "auto"
        try {
            localStorage.setItem(KEY, mode)
        } catch {
            // 保存できなくても、このタブの間は切り替えた設定で動く
        }
        renderLabel(btn)
        post({ type: "setOracleMode", mode })
    })
}

// 対戦が始まった・つなぎ直したときに呼ぶ。次に届く盤面で送り直す
export function resetOracleSync(): void {
    synced = false
}

// 盤面が届くたびに呼ぶ。ボタンは自分の場に創界神ネクサスがあるときだけ見せる
export function syncOracleMode(view: GameView, btn: HTMLElement): void {
    btn.classList.toggle("hidden", view.spectating === true || (view.players[view.you].field.grandwalkers.length === 0 && view.players[view.you].field.creationStones.length === 0))
    if (view.spectating) return
    if (view.winner) synced = false // 再戦は新しい対戦になり、サーバーの設定は自動に戻る
    else if (!synced) {
        synced = true
        post({ type: "setOracleMode", mode })
    }
}
