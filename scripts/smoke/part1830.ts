// smoke パート1830（BSC26 u04：030・045・048・X03・017・018・019・X02・X05、F2・F3）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    refreshSpirit,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonPreludeSpecs } from "../../shared/rules/summonPrelude"

const RAINBOW = "BSC26-030"
const ROSE = "BSC26-045"
const MAGIC = "BSC26-048"
const BIOLLANTE = "BSC26-X03"
const HEDORAH = "BSC26-017"
const DESTROYAH = "BSC26-018"
const GIGAN = "BSC26-019"
const BURNING = "BSC26-X02"
const MECHA = "BSC26-X05"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN1 = "BSC26-020" // マタンゴ（緑・コスト1）
const MOTHRA = "BSC26-021" // 原始モスラ（緑・コスト2）
const BATTRA = "BSC26-031" // 破壊の魔獣バトラ

console.log("=== 前提 ===")
{
    assert(getCard(RAINBOW).name === "守護神獣レインボーモスラ", "030")
    assert(getCard(ROSE).name === "湖に咲く薔薇" && getCard(ROSE).type === "nexus", "045")
    assert(getCard(MAGIC).name === "鱗粉＆プリズム光線" && getCard(MAGIC).type === "magic", "048")
    assert(getCard(BIOLLANTE).name === "バイオ怪獣ビオランテ", "X03")
    assert(getCard(HEDORAH).name === "公害怪獣ヘドラ", "017")
    assert(getCard(DESTROYAH).name === "完全生命体デストロイア", "018")
    assert(getCard(GIGAN).name === "サイボーグ怪獣ガイガン", "019")
    assert(getCard(BURNING).name === "怪獣王バーニングゴジラ", "X02")
    assert(getCard(MECHA).name === "サイボーグ怪獣メカキングギドラ", "X05")
    assert(getCard(BATTRA).name.includes("バトラ"), `BATTRA=${getCard(BATTRA).name}`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function drain(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const pc = s.pendingChoice
        if (pc.options && pc.options.length > 0) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        else if (pc.candidates.length > 0) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. 030 アタック時モード選択＋モスラアタックで戻す ===")
{
    const s = game("030", true)
    const me = put(s, "p1", RAINBOW, 2)
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    const c = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // モード選択（3体疲労）を選ぶ
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        const opt = pc.options?.find((o) => o.includes("3体"))
        if (opt) handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        else if (pc.options?.length) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        else if (pc.candidates.length) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    assert(a.isRested && b.isRested && c.isRested, "030: コスト4以下3体疲労")
    // フラッシュを閉じてライフ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    // モスラアタックで疲労相手を手札へ（030 Lv2）
    const mothra = put(s, "p1", MOTHRA, 1)
    const handBefore = s.players.p2.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: mothra.instanceId })
    drain(s)
    assert(s.players.p2.hand.length === handBefore + 1, "030: 疲労相手1体が手札に戻った")
}

console.log("=== 2. 045 召喚でコア＋フラッシュ召喚 ===")
{
    const s = game("045")
    const nexus = put(s, "p1", ROSE, 5)
    s.players.p1.hand = [GREEN1, BIOLLANTE]
    // コスト4以上の緑：RAINBOW cost7 を手札から
    s.players.p1.hand = [RAINBOW, BIOLLANTE]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    drain(s)
    assert(nexus.cores === 6, `045: ネクサスにコア+1 (${nexus.cores})`)
    // アタックステップで起動
    handleAction(s, "p1", { type: "nextPhase" })
    const atk = s.players.p1.field.spirits.find((sp) => sp.cardId === RAINBOW)!
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    drain(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BSC26-045-e2" })
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BIOLLANTE), "045: ビオランテ無償召喚")
    assert(nexus.cores === 2, `045: コア5個トラッシュ後、ビオランテ召喚で+1 (${nexus.cores})`)
}

console.log("=== 3. 048 疲労＋モスラ/バトラでデッキ下 ===")
{
    const s = game("048", true)
    put(s, "p1", MOTHRA, 1)
    put(s, "p1", BATTRA, 1)
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MAGIC]
    handleAction(s, "p1", { type: "nextPhase" })
    const atk = s.players.p1.field.spirits[0]!
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    drain(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    drain(s)
    assert(a.isRested || b.isRested || s.players.p2.deck.length > 40 || !s.players.p2.field.spirits.includes(a) || !s.players.p2.field.spirits.includes(b), "048: 疲労またはデッキ下")
    assert(s.players.p2.field.spirits.length === 1, `048: 疲労状態1体がデッキ下へ (残${s.players.p2.field.spirits.length})`)
}

console.log("=== 4. X03 コア保護＋アタック/ブロック疲労で回復 ===")
{
    const s = game("x03", true)
    const me = put(s, "p1", BIOLLANTE, 3)
    const opp = put(s, "p2", VANILLA, 1)
    // コア移動で取り除けない
    handleAction(s, "p1", { type: "moveCore", instanceId: opp.instanceId, direction: "remove" })
    assert(opp.cores === 1, "X03: 相手コアを取り除けない")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    drain(s)
    assert(opp.isRested, "X03: アタック時疲労")
    assert(me.isRested === false, "X03: コア2個以下を疲労させて回復")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    // ブロック時：相手ターンにして相手アタック、こちらブロック
    const s2 = game("x03-block", true)
    const me2 = put(s2, "p1", BIOLLANTE, 3)
    const opp2 = put(s2, "p2", VANILLA, 1)
    const opp3 = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    handleAction(s2, "p2", { type: "attack", instanceId: opp2.instanceId })
    drain(s2)
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    declareBlock(s2, "p1", me2.instanceId)
    drain(s2)
    assert(opp3.isRested || opp2.isRested, "X03: ブロック時疲労")
}

console.log("=== 5. F2 017 トラッシュから赤/紫召喚で有償召喚、緑では不発 ===")
{
    const s = game("f2", true)
    s.players.p1.trashCards = [HEDORAH]
    s.players.p1.hand = [VANILLA]
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice !== null, "F2: 赤召喚で確認待ち")
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === HEDORAH), "F2: ヘドラ召喚")
    assert(s.players.p1.reserve < reserveBefore, "F2: コストを支払った")
    const s2 = game("f2-green", true)
    s2.players.p1.trashCards = [HEDORAH]
    s2.players.p1.hand = [GREEN1]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    drain(s2)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === HEDORAH), "F2: 緑召喚では誘発しない")
}

console.log("=== 6. 017 バトル終了時破壊 ===")
{
    const s = game("017-battle", true)
    const me = put(s, "p1", HEDORAH, 1)
    const opp = put(s, "p2", BURNING, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    drain(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    declareBlock(s, "p2", opp.instanceId)
    drain(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    drain(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "017: バトル相手が破壊された")
}

console.log("=== 7. F3 018 トラッシュ戻して軽減召喚（画面spec→サーバー）＋アタック破棄破壊 ===")
{
    const s = game("f3", true)
    s.players.p1.trashCards = [DESTROYAH, DESTROYAH, VANILLA, MAGIC]
    s.players.p1.hand = [DESTROYAH]
    const specs = summonPreludeSpecs(s, "p1", DESTROYAH, { zone: "hand", index: -1 })
    assert(specs.length === 1 && specs[0]!.op === "moveCards" && specs[0]!.candidateIds.length === 2, `F3: spec候補2枚 (${JSON.stringify(specs.map((x) => x.candidateIds))})`)
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BSC26-018-e1", instanceIds: specs[0]!.candidateIds }],
    })
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESTROYAH), "F3: 召喚できた")
    assert(s.players.p1.hand.filter((id) => id === DESTROYAH).length === 2, "F3: トラッシュ2枚が手札へ")
    assert(s.players.p1.trashCards.length === 2, "F3: 非対象はトラッシュに残る")
    // コスト8-2軽減-? 軽減シンボルなし場なので支払い+維持1 = 7
    assert(reserveBefore - s.players.p1.reserve === 7, `F3: 支払い7 (実際${reserveBefore - s.players.p1.reserve})`)
    // 8枚以上・非対象は拒否
    const s2 = game("f3-reject", true)
    s2.players.p1.trashCards = [VANILLA]
    s2.players.p1.hand = [DESTROYAH]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, preludeTargets: [{ effectId: "BSC26-018-e1", instanceIds: ["trash:0"] }] })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === DESTROYAH), "F3: 非対象指定は拒否")
    // 効果で手札を増やせないときは選ばせない（BS18-048 猛将レオニダース）
    const lock = game("f3-lock", true)
    lock.players.p1.trashCards = [DESTROYAH, DESTROYAH]
    lock.players.p1.hand = [DESTROYAH]
    put(lock, "p2", "BS18-048", 1)
    assert(summonPreludeSpecs(lock, "p1", DESTROYAH, { zone: "hand", index: -1 }).length === 0, "F3: 効果で手札を増やせないときは、トラッシュから戻す選択が出ない")
    // アタック時
    const s3 = game("018-attack", true)
    const me = put(s3, "p1", DESTROYAH, 3)
    const opp = put(s3, "p2", VANILLA, 1)
    s3.players.p1.deck = [VANILLA, VANILLA, MAGIC, MAGIC, MAGIC, ...s3.players.p1.deck]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: me.instanceId })
    drain(s3)
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "018: 破棄スピリット枚数分破壊")
}

console.log("=== 8. 019 赤アタック戻す＋白アタックドロー＋色 ===")
{
    const s = game("019", true)
    const me = put(s, "p1", GIGAN, 4)
    const opp = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    const oppHandBefore = s.players.p2.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    drain(s)
    assert(s.players.p2.hand.length === oppHandBefore + 1, "019: 赤アタックで相手手札へ")
    assert(s.players.p1.hand.length === handBefore + 1, "019: 白アタックでドロー")
    assert(getCard(GIGAN).effects.some((e) => e.kind === "colorAs"), "019: colorAs")
    void opp
}

console.log("=== 9. X02 コア保護＋エンド破壊＋アタック破壊 ===")
{
    const s = game("x02", true)
    const me = put(s, "p1", BURNING, 6)
    const opp = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "moveCore", instanceId: me.instanceId, direction: "remove" })
    assert(me.cores === 6, "X02: 自身コアを取り除けない")
    s.phase = "end"
    fireStepTriggers(s, "end")
    drain(s)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "X02: コア8以上で自身破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "X02: BP20000以下すべて破壊")
    const s2 = game("x02-attack", true)
    const me2 = put(s2, "p1", BURNING, 5)
    const opp2 = put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    drain(s2)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "X02: アタック時破壊")
}

console.log("=== 10. X05 手札誘発＋召喚時＋回復で再発揮 ===")
{
    const s = game("x05", true)
    const gidora = put(s, "p1", MECHA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MECHA]
    destroySpirit(s, "p1", gidora.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MECHA), "X05: 手札から無償召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId) || s.players.p2.deck.length > 40, "X05: 召喚時で戻す/破壊")
    // 回復誘発：Lv2 メカ＋赤スピリット回復
    const s2 = game("x05-refresh", true)
    const me2 = put(s2, "p1", MECHA, 3)
    const red = put(s2, "p1", VANILLA, 1)
    red.isRested = true
    const opp2 = put(s2, "p2", VANILLA, 1)
    // リフレッシュ相当：refreshSpirit 経由が無いので回復効果カードで代用せず、直接は避け fieldEvent 発火を確認
    refreshSpirit(s2, "p1", red)
    drain(s2)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId) || s2.players.p2.deck.length > 40, "X05: 回復で召喚時再発揮")
    void me2
}

console.log("すべてのチェックに合格しました 🎉（part1830）")
