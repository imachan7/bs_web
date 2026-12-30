// smoke part2307（BSC34-008 斬騎士ウスバロウ：008-1 の召喚コスト・008-2 の殻人の消滅/破壊、BS51-026 破壊牛竜ナンディン：026-2 の【転神】の発揮の確認）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHIVA = "BS48-X09" // 破壊の創界神シヴァ（ネクサス。【転神】の起動 e2・コスト2）
const SAGA = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（神話ブレイヴ）
const NANDIN = "BS51-026" // 破壊牛竜ナンディン（Lv2・3 でアタックステップ開始時にシヴァを聞く）
const A_SP = "BS41-036" // AN-SO2（白・コスト1・名前に「A」）
const A_KAI = "BS49-028" // 蜂人騎士コアシナ・ワスプA（緑・コスト3・系統「殻人」・名前に「A」）
const USUBA = "BSC34-008" // 斬騎士ウスバロウ
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHIVA).name === "破壊の創界神シヴァ" && getCard(SHIVA).type === "nexus", "SHIVAは破壊の創界神シヴァ（ネクサス）")
    assert(getCard(SAGA).name === "聖蓮神剣リグ・ヴェーダ", "SAGAは神話ブレイヴ")
    assert(getCard(NANDIN).name === "破壊牛竜ナンディン" && getCard(NANDIN).type === "spirit", "NANDINは破壊牛竜ナンディン")
    assert(getCard(A_SP).name.includes("A") && getCard(A_SP).cost === 1, "A_SPは名前に「A」を含むコスト1のスピリット")
    assert(getCard(A_KAI).name.includes("A") && getCard(A_KAI).family?.includes("殻人"), "A_KAIは「A」を含み系統殻人")
    assert(getCard(USUBA).name === "斬騎士ウスバロウ", "USUBAは斬騎士ウスバロウ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 008 を「このターンの間貸した」状態（lendSelfThisTurn が作る仮想発生源と同じ形）
function lendUsuba(s: GameState, pid: PlayerId): void {
    const v = createInstance(USUBA, s.turn, 0)
    v.instanceId = `virtual-${v.instanceId}`
    s.players[pid].turnVirtualInstances.push(v)
}

console.log("=== 008-1. 名前に「A」を含むスピリットの召喚コストが2（緑1）になる ===")
{
    const s = game("usuba-cost")
    assert(effectiveCost(s, "p1", getCard(A_SP)) === 1, "貸していなければ元のコスト1のまま")
    lendUsuba(s, "p1")
    assert(effectiveCost(s, "p1", getCard(A_SP)) === 2, "貸していれば「A」を含むスピリットのコストは2（緑の軽減なし）")
    assert(effectiveCost(s, "p1", getCard(VANILLA)) === 1, "名前に「A」が無いカードは変わらない")
    put(s, "p1", A_KAI, 0)
    assert(effectiveCost(s, "p1", getCard(A_SP)) === 1, "自分の緑のシンボルで軽減される（軽減は緑1つ）")
}
console.log("=== 008-1. このターンだけ（次のターンには戻る）・貸した本人のスピリットに付かない ===")
{
    const s = game("usuba-turn")
    lendUsuba(s, "p1")
    put(s, "p2", USUBA, 0) // 相手場の008は貸していないので効かない
    s.players.p1.turnVirtualInstances = []
    assert(effectiveCost(s, "p1", getCard(A_SP)) === 1, "貸した効果が終わった後は元に戻る")
}

console.log("=== 008-1. 【アクセル】を実際に使い、「A」を含むスピリットの【アクセル】を手札・手元から2コストで使う ===")
{
    const MUTSUBA = "BS50-032" // 六刃騎士ムツバセイボウ・A（【アクセル：3(1)】。本来は3コスト）
    const LEONTIUS = "BS48-045" // 神槍の鋼鉄機士レオンティウス（アタック時に手元の【アクセル】を使える）
    assert(getCard(LEONTIUS).name === "神槍の鋼鉄機士レオンティウス", "LEONTIUSの確認")
    assert(getCard(MUTSUBA).name.includes("A") && getCard(MUTSUBA).type === "spirit", "MUTSUBAは「A」を含むスピリット")
    for (const from of ["hand", "tegamoto"] as const) {
        const s = game(`usuba-accel-${from}`)
        const p = s.players.p1
        const attacker = put(s, "p1", from === "hand" ? VANILLA : LEONTIUS, 1)
        put(s, "p2", VANILLA, 1)
        p.hand = from === "hand" ? [USUBA, MUTSUBA] : [USUBA]
        p.tegamoto = from === "tegamoto" ? [MUTSUBA] : []
        const use = (cardId: string, effectId: string) => handleAction(s, "p1", { type: "useHandAbility", handIndex: p.hand.indexOf(cardId), effectId })
        s.phase = "main"
        assert(use(USUBA, "BSC34-008-e1") !== null, "メインステップでは使えない")
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        const before = p.reserve
        const err = use(USUBA, "BSC34-008-e1")
        assert(err === null && p.reserve === before - 3, `【アクセル】を3コストで使う（${String(err)}・${before}→${p.reserve}）`)
        assert(p.tegamoto.includes(USUBA), "使った後は手元に置かれる")
        while (s.priorityPlayer !== "p1") if (handleAction(s, "p2", { type: "pass" }) !== null) break
        const mid = p.reserve
        if (from === "tegamoto") p.tegamoto = [MUTSUBA]
        const err2 = from === "hand" ? use(MUTSUBA, "BS50-032-e3") : handleAction(s, "p1", { type: "activateAbility", instanceId: attacker.instanceId, effectId: "BS48-045-e2" })
        assert(err2 === null && p.reserve === mid - 2, `${from}の「A」の【アクセル】が2コストになる（${String(err2)}・${mid}→${p.reserve}）`)
    }
}

console.log("=== 008-2. 神話ブレイヴがある間、殻人のスピリットとバトルしている相手のスピリットが破壊/消滅されたとき、相手のライフのコア1個をトラッシュへ ===")
function battleSetup(seed: string, withSaga: boolean, usubaCores: number, own: string, turn: PlayerId = "p1"): { s: GameState; opp: ReturnType<typeof put> } {
    const s = game(seed)
    s.turnPlayer = turn
    const me = put(s, "p1", own, 3)
    const opp = put(s, "p2", VANILLA, 1)
    if (withSaga) put(s, "p1", SAGA, 0)
    put(s, "p1", USUBA, usubaCores)
    s.battle = { attackerInstanceId: me.instanceId, blockerInstanceId: opp.instanceId, directed: false } as GameState["battle"]
    return { s, opp }
}
{
    const { s, opp } = battleSetup("usuba-dest", true, 3, A_KAI)
    const life = s.players.p2.life
    const trash = s.players.p2.trashCores
    destroySpirit(s, "p2", opp.instanceId, "destroy")
    assert(s.players.p2.life === life - 1 && s.players.p2.trashCores === trash + 1, "破壊されたとき相手のライフのコア1個がトラッシュへ")
}
{
    const { s, opp } = battleSetup("usuba-vanish", true, 3, A_KAI)
    const life = s.players.p2.life
    destroySpirit(s, "p2", opp.instanceId, "deplete")
    assert(s.players.p2.life === life - 1, "消滅（コア割れ）でも同じく働く")
}
{
    const { s, opp } = battleSetup("usuba-nosaga", false, 3, A_KAI)
    const life = s.players.p2.life
    destroySpirit(s, "p2", opp.instanceId, "destroy")
    assert(s.players.p2.life === life, "神話ブレイヴが無ければ働かない")
}
{
    const { s, opp } = battleSetup("usuba-notsakai", true, 3, VANILLA)
    const life = s.players.p2.life
    destroySpirit(s, "p2", opp.instanceId, "destroy")
    assert(s.players.p2.life === life, "バトルしている自分のスピリットが殻人でなければ働かない")
}
{
    const { s, opp } = battleSetup("usuba-lv1", true, 1, A_KAI)
    const life = s.players.p2.life
    destroySpirit(s, "p2", opp.instanceId, "destroy")
    assert(s.players.p2.life === life, "Lv1では働かない")
}
{
    const { s, opp } = battleSetup("usuba-opp", true, 3, A_KAI, "p2")
    const life = s.players.p2.life
    destroySpirit(s, "p2", opp.instanceId, "destroy")
    assert(s.players.p2.life === life, "相手のアタックステップでは働かない")
}

console.log("=== 026-2. 自分のアタックステップ開始時、破壊の創界神シヴァに【転神】するか持ち主が選ぶ（対話あり） ===")
{
    const s = game("tenshin-yes", true)
    put(s, "p1", NANDIN, 3) // Lv2
    const shiva = putGw(s, "p1", SHIVA, 2)
    fireStepTriggers(s, "attack")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.options?.includes("発動する") === true, "持ち主に【転神】の発揮を聞かれる")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" } as never)
    assert(shiva.tenshin !== undefined && shiva.cores === 0, "「はい」で【転神】し、コア2個がボイドへ（支払い）")
}
{
    const s = game("tenshin-no", true)
    put(s, "p1", NANDIN, 3)
    const shiva = putGw(s, "p1", SHIVA, 2)
    fireStepTriggers(s, "attack")
    handleAction(s, "p1", { type: "resolveChoice" } as never)
    assert(shiva.tenshin === undefined && shiva.cores === 2, "「いいえ」なら【転神】せず、コアも減らない")
}
{
    const s = game("tenshin-two", true)
    put(s, "p1", NANDIN, 3)
    const a = putGw(s, "p1", SHIVA, 2)
    const b = putGw(s, "p1", SHIVA, 2)
    fireStepTriggers(s, "attack")
    handleAction(s, "p1", { type: "resolveChoice" } as never) // 1つ目はいいえ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "2つ目のシヴァにも続けて聞かれる")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" } as never)
    assert(a.tenshin === undefined && b.tenshin !== undefined, "聞かれた2つ目だけが【転神】する")
}
console.log("=== 026-2. 聞かれない場面 ===")
{
    const s = game("tenshin-lv1", true)
    put(s, "p1", NANDIN, 1) // Lv1
    putGw(s, "p1", SHIVA, 2)
    fireStepTriggers(s, "attack")
    assert(s.pendingChoice === null, "026がLv1のときは聞かれない")
}
{
    const s = game("tenshin-opp", true)
    s.turnPlayer = "p2"
    put(s, "p1", NANDIN, 3)
    putGw(s, "p1", SHIVA, 2)
    fireStepTriggers(s, "attack")
    assert(s.pendingChoice === null, "相手のアタックステップでは聞かれない")
}
{
    const s = game("tenshin-short", true)
    put(s, "p1", NANDIN, 3)
    const shiva = putGw(s, "p1", SHIVA, 1) // コア2個を払えない
    fireStepTriggers(s, "attack")
    assert(s.pendingChoice === null && shiva.tenshin === undefined, "コアが足りなければ聞かれず、【転神】もしない")
}
{
    const s = game("tenshin-auto", false)
    put(s, "p1", NANDIN, 3)
    const shiva = putGw(s, "p1", SHIVA, 2)
    fireStepTriggers(s, "attack")
    assert(shiva.tenshin !== undefined && shiva.cores === 0, "非対話では既定で発揮する")
}

console.log("=== 026-1. アタック時：裏向きを1枚手元へ。裏向きの手元が3枚以上なら、ボイドからコア2個をシヴァに ===")
{
    const s = game("nandin-a1")
    const nandin = put(s, "p1", NANDIN, 1) // Lv1
    const shiva = putGw(s, "p1", SHIVA, 0)
    s.players.p1.tegamotoFaceDown = []
    fireTrigger(s, "p1", nandin, "onAttack")
    assert((s.players.p1.tegamotoFaceDown?.length ?? 0) === 1, "デッキの上から1枚を裏向きで手元に置いた")
    assert(shiva.cores === 0, "裏向きが3枚未満ならコアは置かれない")
}
{
    const s = game("nandin-a3")
    const nandin = put(s, "p1", NANDIN, 1)
    const shiva = putGw(s, "p1", SHIVA, 0)
    s.players.p1.tegamotoFaceDown = ["x", "y", "z"]
    fireTrigger(s, "p1", nandin, "onAttack")
    assert((s.players.p1.tegamotoFaceDown?.length ?? 0) === 4, "裏向きの手元が3枚以上（前半で1枚増えて4枚）")
    assert(shiva.cores === 2, "裏向きの手元が3枚以上のとき、ボイドからシヴァにコア2個")
}

console.log("すべてのチェックに合格しました 🎉（part2307）")
