// smoke パート2196（創界神ネクサスのフラッシュで使う【神域】と、コアの数を選ぶ【神技：3/5】が、場の札からボタンで使えること。以前は【神技：N】のボタンしか作らず、画面からは使えなかった。#2408）
import { assert, createGame, createInstance, handleAction, refreshLevelAsOverrides, runTurnStart, viewFor } from "./helpers"
import type { GameState } from "./helpers"
import { domainButtons, skillButtons } from "../../public/src/ui/grandwalkerCard"

const VANILLA = "BS01-002"
// ボタンの中身（どの効果を送るか・文字）だけを見るので、要素は入れ物で足りる
;(globalThis as { document?: unknown }).document = { createElement: () => ({ dataset: {}, appendChild: () => undefined }) }

// attacker が p1 でアタックし、フラッシュの優先権が p1 にある場面
function scene(gwId: string, cores: number, attacker: string, tegamoto: string[] = []): { s: GameState; gw: string } {
    const s = createGame("domain", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    const p = s.players.p1
    p.reserve = 10
    p.tegamoto = tegamoto
    const gw = createInstance(gwId, 1, cores)
    const atk = createInstance(attacker, 1, 1)
    p.field.grandwalkers.push(gw)
    p.field.spirits.push(atk)
    s.players.p2.field.spirits.push(createInstance(VANILLA, 1, 1))
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックできる")
    for (let i = 0; s.pendingChoice && i < 9; i++) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice" })
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパスして、自分のフラッシュになる")
    return { s, gw: gw.instanceId }
}
function buttons(s: GameState, id: string): { domain: HTMLButtonElement[]; skill: HTMLButtonElement[] } {
    const view = viewFor(s, { kind: "player", pid: "p1" })
    const inst = view.players.p1.field.grandwalkers.find((g) => g.instanceId === id)!
    return { domain: domainButtons(view, inst), skill: skillButtons(view, inst, false) }
}

console.log("=== 1. 使えるとき、【神技】とは別に【神域】のボタンが1つ出て、押すと使える ===")
for (const [name, effectId, gwId, cores, attacker, tegamoto] of [
    ["松田 啓人", "CB07-CP01-e2", "CB07-CP01", 5, "CB07-X01", []],
    ["牧野 留姫", "CB07-CP03-e2", "CB07-CP03", 5, "CB07-X06", []],
    ["創界神アテナ", "BS46-X11-e3", "BS46-X11", 6, VANILLA, ["BS07-028"]],
] as const) {
    const { s, gw } = scene(gwId, cores, attacker, [...tegamoto])
    const { domain, skill } = buttons(s, gw)
    assert(domain.length === 1 && domain[0]!.dataset.effect === effectId && domain[0]!.textContent === "神域", `${name}：【神域】のボタンが1つ出る（実際: ${domain.map((b) => b.dataset.effect).join()}）`)
    assert(skill.every((b) => b.dataset.effect !== effectId), `${name}：【神技】のボタンと重ならない`)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: domain[0]!.dataset.activate!, effectId: domain[0]!.dataset.effect! })
    assert(err === null, `${name}：ボタンが送る操作をサーバーが受け付ける（err=${err}）`)
}

console.log("=== 2. 使えないときは【神域】のボタンを出さない ===")
{
    const lv1 = scene("CB07-CP01", 4, "CB07-X01")
    assert(buttons(lv1.s, lv1.gw).domain.length === 0, "Lv1（コア4個）では出ない")
    const other = scene("CB07-CP01", 5, VANILLA)
    assert(buttons(other.s, other.gw).domain.length === 0, "アタックしているのが「デュークモン」でなければ出ない")
}

console.log("=== 3. 創界神ゼウス【神技：3/5】（コアの数を選ぶ形）にもボタンが出て、文字は「神域」でなく「神技」 ===")
{
    const { s, gw } = scene("BS46-X09", 8, VANILLA)
    const { domain, skill } = buttons(s, gw)
    assert(skill.length === 0, "【神技：N】のボタンには出ない形であること（前提）")
    assert(domain.length === 1 && domain[0]!.dataset.effect === "BS46-X09-e2" && domain[0]!.textContent === "神技", `創界神ゼウス：【神技】のボタンが1つ出る（実際: ${domain.map((b) => `${b.dataset.effect}:${b.textContent}`).join()}）`)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: domain[0]!.dataset.activate!, effectId: domain[0]!.dataset.effect! })
    assert(err === null, `創界神ゼウス：ボタンが送る操作をサーバーが受け付ける（err=${err}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2196）")
