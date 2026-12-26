// smoke パート2032（《神託》・【界放】・《煌臨》の演出イベント coreFlow / kourin。docs/design/VFX_GRANDWALKER_KOURIN.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・《神託》星竜/界渡/化神＆コスト3以上）
const HIHI = "BS44-006" // シャーマント・ヒヒ（赤・スピリット・コスト3・界渡/皇獣）
const APOLLOWURM = "BS44-X01" // 太陽神星龍アポロヴルム（赤・スピリット・コスト7・化神/星竜・《煌臨》＆【界放：2】）
const NOVA = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・スピリット・コスト8・星竜。ontoCardId 検証用の煌臨元）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜・《神託》対象外）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(APOLLON).nexusKind === "grandwalker", "APOLLONは創界神アポローン")
    assert(getCard(HIHI).name === "シャーマント・ヒヒ" && getCard(HIHI).cost === 3 && getCard(HIHI).family.includes("界渡"), "HIHIはコスト3の界渡")
    assert(getCard(APOLLOWURM).name === "太陽神星龍アポロヴルム" && getCard(APOLLOWURM).family.includes("星竜"), "APOLLOWURMは星竜")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 《神託》（召喚から）：対象スピリット召喚で coreFlow が出る ===")
{
    const s = game("oracle-summon-hit")
    const gw = putGrandwalker(s, "p1", APOLLON, 0)
    s.players.p1.hand = [HIHI]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
    assert(err === null, `召喚が通る: ${String(err)}`)
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === HIHI)
    assert(summoned !== undefined, "シャーマント・ヒヒが場に出ている")
    assert(gw.cores === 1, `創界神のコアが1になっている: ${gw.cores}`)
    const flows = s.events.filter((e) => e.type === "coreFlow")
    assert(flows.length === 1, `coreFlow が1件出る: ${flows.length}`)
    const ev = flows[0]!
    assert(ev.pid === "p1" && ev.reason === "oracle", `pid/reason が一致: ${JSON.stringify(ev)}`)
    assert(
        Array.isArray(ev.fromInstanceIds) && ev.fromInstanceIds.length === 1 && ev.fromInstanceIds[0] === summoned?.instanceId,
        `fromInstanceIds が召喚個体と一致: ${JSON.stringify(ev.fromInstanceIds)}`,
    )
    assert(ev.toInstanceId === gw.instanceId && ev.count === 1, `toInstanceId/count が一致: ${JSON.stringify(ev)}`)
}

console.log("=== 2. 《神託》（配置時のデッキ破棄）：対象2枚で from='trash', count=2 の coreFlow が出る ===")
{
    const s = game("oracle-deploy-hit")
    s.players.p1.hand = [APOLLON]
    s.players.p1.deck = [HIHI, HIHI, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySources: [] })
    assert(err === null, `配置が通る: ${String(err)}`)
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === APOLLON)
    assert(gw !== undefined && gw.cores === 2, `創界神にコア2個置かれる: ${gw?.cores}`)
    const flows = s.events.filter((e) => e.type === "coreFlow")
    assert(flows.length === 1, `coreFlow が1件出る: ${flows.length}`)
    const ev = flows[0]!
    assert(
        ev.pid === "p1" && ev.reason === "oracle" && ev.fromInstanceIds === "trash" && ev.toInstanceId === gw?.instanceId && ev.count === 2,
        `配置《神託》の coreFlow 内容が一致: ${JSON.stringify(ev)}`,
    )
}

console.log("=== 3. 《神託》が出ない場面①：対象でないカード（コスト1地竜）の召喚 ===")
{
    const s = game("oracle-summon-miss")
    const gw = putGrandwalker(s, "p1", APOLLON, 0)
    s.players.p1.hand = [VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
    assert(err === null, `召喚が通る: ${String(err)}`)
    assert(gw.cores === 0, `創界神のコアは増えない: ${gw.cores}`)
    const flows = s.events.filter((e) => e.type === "coreFlow")
    assert(flows.length === 0, `対象外召喚では coreFlow が出ない: ${flows.length}`)
}

console.log("=== 4. 《神託》が出ない場面②：配置時のデッキ破棄で対象0枚（コアが増えなかったとき） ===")
{
    const s = game("oracle-deploy-zero")
    s.players.p1.hand = [APOLLON]
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySources: [] })
    assert(err === null, `配置が通る: ${String(err)}`)
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === APOLLON)
    assert(gw !== undefined && gw.cores === 0, `創界神のコアは0のまま: ${gw?.cores}`)
    const flows = s.events.filter((e) => e.type === "coreFlow")
    assert(flows.length === 0, `増えた数が0のときは coreFlow が出ない: ${flows.length}`)
}

console.log("=== 5. 【界放】が出る場面：創界神アポローンのコア2個を太陽神星龍アポロヴルムへ置く ===")
{
    const s = game("kaihou-hit", true)
    const gw = putGrandwalker(s, "p1", APOLLON, 3)
    const sp = putSpirit(s, "p1", APOLLOWURM, 3)
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `アタック宣言が通る: ${String(err)}`)
    // アタック時効果の順番選択・モード選択を対話で進める（【界放：2】の創界神コースを選ぶ）
    const collectedFlows: Array<Extract<(typeof s.events)[number], { type: "coreFlow" }>> = []
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options) {
            const kaihouIdx = pc.options.findIndex((o) => o.includes("創界神ネクサス") || o.includes("界放"))
            const opt = kaihouIdx >= 0 ? pc.options[kaihouIdx]! : pc.options[0]!
            const e2 = handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
            assert(e2 === null, `選択が通る: ${String(e2)}`)
            for (const ev of s.events) {
                if (ev.type === "coreFlow") collectedFlows.push(ev)
            }
        } else {
            break
        }
    }
    assert(gw.cores === 1 && sp.cores === 5, `創界神からコア2個移動している (gw=${gw.cores}, sp=${sp.cores})`)
    assert(collectedFlows.length === 1, `【界放】の coreFlow が1件出る: ${collectedFlows.length}`)
    const ev = collectedFlows[0]!
    assert(
        ev.pid === "p1" &&
            ev.reason === "kaihou" &&
            Array.isArray(ev.fromInstanceIds) &&
            ev.fromInstanceIds.length === 1 &&
            ev.fromInstanceIds[0] === gw.instanceId &&
            ev.toInstanceId === sp.instanceId &&
            ev.count === 2,
        `【界放】の coreFlow 内容が一致: ${JSON.stringify(ev)}`,
    )
}

console.log("=== 6. 【界放】が出ない場面：創界神のコアが足りず払えないとき ===")
{
    const s = game("kaihou-unpayable", false)
    const gw = putGrandwalker(s, "p1", APOLLON, 1) // 【界放：2】に対して1個しか無い
    const sp = putSpirit(s, "p1", APOLLOWURM, 3)
    s.players.p1.trashCores = 0 // トラッシュ側の選択肢も払えない
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `アタック宣言が通る: ${String(err)}`)
    assert(gw.cores === 1 && sp.cores === 3, `コアが動いていない (gw=${gw.cores}, sp=${sp.cores})`)
    const flows = s.events.filter((e) => e.type === "coreFlow")
    assert(flows.length === 0, `【界放】を払えないときは coreFlow が出ない: ${flows.length}`)
}

console.log("=== 7. 《煌臨》（手札から）：kourin イベントと《神託》coreFlow が出る ===")
{
    const s = game("kourin-hand-hit", false)
    const gw = putGrandwalker(s, "p1", APOLLON, 0)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const baseSp = putSpirit(s, "p1", NOVA, 2)
    s.players.p1.hand = [APOLLOWURM]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言が通る")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパスして自分にフラッシュ権が移る")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseSp.instanceId })
    assert(err === null, `《煌臨》が通る: ${String(err)}`)
    const kourinEvs = s.events.filter((e) => e.type === "kourin")
    assert(kourinEvs.length === 1, `kourin イベントが1件出る: ${kourinEvs.length}`)
    const kev = kourinEvs[0]!
    assert(
        kev.pid === "p1" &&
            kev.cardId === APOLLOWURM &&
            kev.cardName === "太陽神星龍アポロヴルム" &&
            kev.ontoCardId === NOVA &&
            kev.instanceId === baseSp.instanceId &&
            kev.from === "hand",
        `kourin イベントの内容が一致（ontoCardId=${kev.ontoCardId}）: ${JSON.stringify(kev)}`,
    )
    const oracleEvs = s.events.filter(
        (e): e is Extract<typeof e, { type: "coreFlow" }> => e.type === "coreFlow" && e.reason === "oracle",
    )
    assert(
        oracleEvs.length === 1 &&
            Array.isArray(oracleEvs[0]!.fromInstanceIds) &&
            oracleEvs[0]!.fromInstanceIds[0] === baseSp.instanceId &&
            oracleEvs[0]!.toInstanceId === gw.instanceId &&
            oracleEvs[0]!.count === 1,
        `《煌臨》に伴う《神託》の coreFlow も一致: ${JSON.stringify(oracleEvs)}`,
    )
}

console.log("=== 8. 《煌臨》が出ない場面：対象外のスピリットへの《煌臨》が拒否されたとき ===")
{
    const s = game("kourin-hand-fail", false)
    const nonTarget = putSpirit(s, "p1", VANILLA, 2) // 地竜・コスト1（星竜＆コスト3以上を満たさない）
    s.players.p1.hand = [APOLLOWURM]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: nonTarget.instanceId }) === null, "アタック宣言が通る")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がフラッシュをパス")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonTarget.instanceId })
    assert(err !== null, "対象外スピリットへの《煌臨》はエラーになる")
    const kourinEvs = s.events.filter((e) => e.type === "kourin")
    assert(kourinEvs.length === 0, `拒否されたときは kourin イベントが出ない: ${kourinEvs.length}`)
}

console.log("すべてのチェックに合格しました 🎉（part2032）")
