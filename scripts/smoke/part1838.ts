// smoke パート1838（BSC29P u06：F7 freeSummonFromHand ownSpiritSummoned／F8 ownFieldOnlySelfAndNamed／F9 selfSummonedByOwnEffect・u06 全9枚発火確認）
import {
    act,
    assert,
    currentLevel,
    destroySpirit,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { fireSummonSequence } from "../../server/src/logic/EffectModules"
import type { CardData } from "../../server/src/type"

const JEANNE_L = "LM16-D04" // ［聖剣の乙女］ジャンヌ・ドラニエス（黄・コスト9）
const REIOBA = "PB16-D01" // ［クリスマスパーティ］レイ・オーバ（黄・コスト7）
const FONNINA = "PB16-D02" // ［クリスマスパーティ］フォンニーナ（黄・コスト5）
const DIANA = "PB16-D03" // ［クリスマスパーティ］ディアナ・フルール（黄・コスト6）
const JEANNE_P = "PB16-D04" // ［クリスマスパーティ］ジャンヌ・ドラニエス（黄・コスト7）
const BLACKSTAR = "PB16-D05" // ［クリスマスパーティ］ブラックスター（黄・コスト4）
const OYAKO = "BSC29-024" // 親子の絆（白マジック）
const BLUEIMPACT = "BSC29-028" // ブルーインパクト（青マジック）
const SKI = "LM16-08" // バトルスキー先生のバトスピ講座！（青ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・通常ブレイヴ・コスト3）
// 名前だけを借りるテスト用スピリット（効果なし）
const REIOBA_T = "ZTEST1838-REIOBA"
const NOA_T = "ZTEST1838-NOA"
const SHEEP_T = "ZTEST1838-SHEEP"
const ALEX_T = "ZTEST1838-ALEX"
const ALEX_X_T = "ZTEST1838-ALEXX"
const NEXUS_T = "ZTEST1838-NEXUS"

function temp(cardId: string, name: string, type: "spirit" | "nexus" = "spirit"): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type,
        colors: ["yellow"],
        cost: 3,
        reduction: ["yellow"],
        family: ["詩姫"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    } as CardData)
}
temp(REIOBA_T, "レイ・オーバ（テスト）")
temp(NOA_T, "ノア・フルール（テスト）")
temp(SHEEP_T, "未の十二神皇グロリアス・シープ")
temp(ALEX_T, "巨人大帝アレクサンダー")
temp(ALEX_X_T, "巨人大帝アレクサンダーX")
temp(NEXUS_T, "テストネクサス", "nexus")

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [JEANNE_L, "［聖剣の乙女］ジャンヌ・ドラニエス"],
        [REIOBA, "［クリスマスパーティ］レイ・オーバ"],
        [FONNINA, "［クリスマスパーティ］フォンニーナ"],
        [DIANA, "［クリスマスパーティ］ディアナ・フルール"],
        [JEANNE_P, "［クリスマスパーティ］ジャンヌ・ドラニエス"],
        [BLACKSTAR, "［クリスマスパーティ］ブラックスター"],
        [OYAKO, "親子の絆"],
        [BLUEIMPACT, "ブルーインパクト"],
        [SKI, "バトルスキー先生のバトスピ講座！"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
    assert(getCard(JEANNE_L).cost === 9 && getCard(REIOBA).cost === 7 && getCard(NORMAL_BRAVE).type === "brave", "コスト・種別")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 無償召喚の承諾後に立つ「置くコアの数」の選択を最小コアで答える
function answerCores(s: GameState): void {
    while (s.pendingChoice?.kind === "option" && !s.pendingChoice.handFreeSummon) handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
}

const onField = (s: GameState, pid: PlayerId, cardId: string): number => s.players[pid].field.spirits.filter((sp) => sp.cardId === cardId).length

console.log("=== 1. F7 LM16-D04-e1：名前に「レイ・オーバ」を含む自分のスピリット召喚時（手札2枚・対話） ===")
{
    const s = game("f7-d04-ok", true)
    s.players.p1.hand = [REIOBA_T, JEANNE_L, JEANNE_L]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "レイ・オーバ（テスト）の召喚が通る")
    for (let n = 1; n <= 2; n++) {
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("手札"), `${n}枚目：手札からの無償召喚確認が出る`)
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, `${n}枚目を承諾`)
        answerCores(s)
    }
    assert(onField(s, "p1", JEANNE_L) === 2 && s.players.p1.hand.length === 0, "F7動く：手札のジャンヌ2枚が無償で召喚された")

    const s2 = game("f7-d04-ng-name", true)
    s2.players.p1.hand = [VANILLA, JEANNE_L]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice === null && onField(s2, "p1", JEANNE_L) === 0, "F7動かない：別名のスピリット召喚では誘発しない")

    const s3 = game("f7-d04-ng-opp", true)
    s3.players.p1.hand = [JEANNE_L]
    const inst = createInstance(REIOBA_T, s3.turn, 1, "summon", "hand")
    s3.players.p2.field.spirits.push(inst)
    fireSummonSequence(s3, "p2", inst)
    assert(s3.pendingChoice === null && onField(s3, "p1", JEANNE_L) === 0, "F7動かない：相手の「レイ・オーバ」召喚では誘発しない")
}

console.log("=== 2. F7 PB16-D03-e1：「ノア・フルール」が【オンステージ】で召喚されたとき ===")
{
    const s = game("f7-d03-ok")
    s.players.p1.hand = [DIANA]
    const inst = createInstance(NOA_T, s.turn, 1, "onstage", "hand")
    s.players.p1.field.spirits.push(inst)
    fireSummonSequence(s, "p1", inst)
    assert(onField(s, "p1", DIANA) === 1, "F7動く：【オンステージ】で召喚された「ノア・フルール」で手札のディアナが召喚される")

    const s2 = game("f7-d03-ng")
    s2.players.p1.hand = [DIANA]
    const normal = createInstance(NOA_T, s2.turn, 1, "summon", "hand")
    s2.players.p1.field.spirits.push(normal)
    fireSummonSequence(s2, "p1", normal)
    assert(onField(s2, "p1", DIANA) === 0, "F7動かない：通常召喚の「ノア・フルール」では誘発しない")
    const other = createInstance(REIOBA_T, s2.turn, 1, "onstage", "hand")
    s2.players.p1.field.spirits.push(other)
    fireSummonSequence(s2, "p1", other)
    assert(onField(s2, "p1", DIANA) === 0, "F7動かない：別名のスピリットが【オンステージ】で召喚されても誘発しない")
}

console.log("=== 3. F8 PB16-D04：シンボル固定（e1 クリスマスパーティ黄2／e2 場が自身と「レイ・オーバ」1体だけの間は黄3） ===")
{
    const symbolColors = (s: GameState, inst: ReturnType<typeof createInstance>): string[] => inst.symbolsOverrideContinuous ?? []
    const s = game("f8-ok")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const jeanne = put(s, "p1", JEANNE_P, 3) // Lv2
    const rei = put(s, "p1", REIOBA_T, 1)
    refreshLevelAsOverrides(s)
    assert(symbolColors(s, rei).length === 3 && symbolColors(s, rei).every((c) => c === "yellow"), "e2動く：自身と「レイ・オーバ」1体だけなら黄3つに固定される")
    assert(symbolColors(s, jeanne).length === 2, "e1：クリスマスパーティを含む自身は黄2つに固定される")

    const third = put(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(symbolColors(s, rei).length !== 3, "e2動かない：3体目のスピリットがいると固定が外れる")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== third.instanceId)
    const rei2 = put(s, "p1", REIOBA_T, 1)
    refreshLevelAsOverrides(s)
    assert(symbolColors(s, rei).length !== 3 && symbolColors(s, rei2).length !== 3, "e2動かない：「レイ・オーバ」が2体いると固定されない")

    const s2 = game("f8-lv1")
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    put(s2, "p1", JEANNE_P, 1) // Lv1
    const rei3 = put(s2, "p1", REIOBA_T, 1)
    refreshLevelAsOverrides(s2)
    assert(symbolColors(s2, rei3).length !== 3, "e2動かない：Lv1では固定されない（Lv2・Lv3のみ）")
}

console.log("=== 4. F9 PB16-D02-e1：自分の効果で召喚していたときだけコア+2（疲労2体と同時のうちコア分） ===")
{
    // 4a. 動く：PB16-D05 のアタック時の効果（自分の効果）で手札のフォンニーナを召喚 → 相手2体疲労＋コア+2
    const s = game("f9-ok")
    const attacker = put(s, "p1", BLACKSTAR, 1)
    s.players.p1.hand = [FONNINA]
    const o1 = put(s, "p2", VANILLA, 1)
    const o2 = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const fon = s.players.p1.field.spirits.find((sp) => sp.cardId === FONNINA)
    assert(fon !== undefined, "D05-e1：アタック時に手札のクリスマスパーティを無償召喚できる")
    assert(fon !== undefined && fon.cores === 3, "F9動く：自分の効果で召喚したフォンニーナにコア2個が置かれる（維持1+2）")
    assert(o1.isRested && o2.isRested, "D02-e1：相手のスピリット2体が疲労した")
    assert(s.players.p1.hand.length === 1 && s.players.p1.deck.length === 39, "D05-e1：召喚後にデッキから1枚ドローした（そうしたとき）")

    // 4b. 動かない：通常のメイン召喚ではコアは増えない
    const s2 = game("f9-ng-normal")
    s2.players.p1.hand = [FONNINA]
    const p1 = put(s2, "p2", VANILLA, 1)
    const p2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "フォンニーナを通常召喚")
    const fon2 = s2.players.p1.field.spirits.find((sp) => sp.cardId === FONNINA)
    assert(fon2 !== undefined && fon2.cores === 1, "F9動かない：通常召喚ではコア+2しない")
    assert(p1.isRested && p2.isRested, "D02-e1：通常召喚でも相手2体は疲労する")

    // 4c. 動かない：相手の効果による召喚
    const s3 = game("f9-ng-opp")
    const inst = createInstance(FONNINA, s3.turn, 1, "freeEffect", "hand")
    s3.players.p1.field.spirits.push(inst)
    s3.currentEffectSource = { pid: "p2", effectId: "x" }
    fireSummonSequence(s3, "p1", inst)
    assert(inst.cores === 1, "F9動かない：相手の効果による召喚ではコア+2しない")

    // 4d. D05-e1：断る（optional）・そうしたとき＝召喚できなかったらドローしない
    const s4 = game("d05-nothing")
    const atk = put(s4, "p1", BLACKSTAR, 1)
    s4.players.p1.hand = [VANILLA]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s4.players.p1.deck.length === 40 && s4.players.p1.hand.length === 1, "D05-e1動かない：召喚できるカードが無ければドローしない")
}

console.log("=== 5. LM16-D04-e2：場が自身と「レイ・オーバ」1体だけのとき相手のスピリット/アルティメットすべてを手札に戻す ===")
{
    const s = game("d04-e2-ok")
    put(s, "p1", REIOBA_T, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const inst = createInstance(JEANNE_L, s.turn, 1, "summon", "hand")
    s.players.p1.field.spirits.push(inst)
    fireSummonSequence(s, "p1", inst)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length >= 2, "e2動く：相手のスピリットすべてが手札に戻る")

    const s2 = game("d04-e2-alone")
    put(s2, "p2", VANILLA, 1)
    const alone = createInstance(JEANNE_L, s2.turn, 1, "summon", "hand")
    s2.players.p1.field.spirits.push(alone)
    fireSummonSequence(s2, "p1", alone)
    assert(s2.players.p2.field.spirits.length === 1, "e2動かない：このスピリット1体だけのときは発揮しない（BSC29P_UNITS D04-2 の読み）")

    const s3 = game("d04-e2-third")
    put(s3, "p1", REIOBA_T, 1)
    put(s3, "p1", VANILLA, 1)
    put(s3, "p2", VANILLA, 1)
    const third = createInstance(JEANNE_L, s3.turn, 1, "summon", "hand")
    s3.players.p1.field.spirits.push(third)
    fireSummonSequence(s3, "p1", third)
    assert(s3.players.p2.field.spirits.length === 1, "e2動かない：ほかにスピリットがいると発揮しない")
}

console.log("=== 6. PB16-D01：召喚時に手札のブレイヴと衣装スピリットを同時に無償召喚／アタックステップのブロックされない ===")
{
    const s = game("d01-e1")
    s.players.p1.hand = [NORMAL_BRAVE, JEANNE_L]
    const inst = createInstance(REIOBA, s.turn, 1, "summon", "hand")
    s.players.p1.field.spirits.push(inst)
    fireSummonSequence(s, "p1", inst)
    assert(onField(s, "p1", JEANNE_L) === 1, "D01-e1動く：手札の衣装スピリットが無償召喚される")
    assert(s.players.p1.field.combinedBraves.length >= 1 || s.players.p1.field.spirits.some((sp) => sp.cardId === NORMAL_BRAVE), "D01-e1動く：手札のブレイヴも無償召喚される")
    assert(s.players.p1.hand.length === 0, "D01-e1：手札2枚とも出た")

    const s2 = game("d01-e2")
    const atk = put(s2, "p1", REIOBA, 5) // Lv3
    const other = put(s2, "p1", FONNINA, 1) // クリスマスパーティを含む自分のスピリットもブロックされない
    const blocker = put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(declareBlock(s2, "p2", blocker.instanceId) !== null, "D01-e2動く：Lv3のレイ・オーバのアタックは相手のスピリットにブロックされない")
    void other

    const s3 = game("d01-e2-lv2")
    const atk3 = put(s3, "p1", REIOBA, 3) // Lv2
    const blocker3 = put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(declareBlock(s3, "p2", blocker3.instanceId) === null, "D01-e2動かない：Lv2ではブロックされる")
}

console.log("=== 7. PB16-D03-e2：【トワイライトゴシック】か【シャイニーハーツ】を持つ自分のスピリット2体につき相手1体を手札に戻す ===")
{
    const s = game("d03-e2")
    const atk = put(s, "p1", DIANA, 2) // Lv2（チーム2つ持ち＝1体）
    put(s, "p1", REIOBA, 1) // シャイニーハーツ
    put(s, "p1", VANILLA, 1) // どちらも持たない
    const o1 = put(s, "p2", VANILLA, 1)
    const o2 = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    const back = [o1, o2].filter((o) => !s.players.p2.field.spirits.some((sp) => sp.instanceId === o.instanceId)).length
    assert(back === 1, "D03-e2動く：対象のスピリット2体につき相手1体（ここでは1体）が手札に戻る")

    const s2 = game("d03-e2-lv1")
    const atk2 = put(s2, "p1", DIANA, 1) // Lv1
    put(s2, "p1", REIOBA, 1)
    const o3 = put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === o3.instanceId), "D03-e2動かない：Lv1では発揮しない")
}

console.log("=== 8. BSC29-024 親子の絆（フラッシュ。バトル終了時にアタックステップを終了） ===")
{
    const battle = (seed: string, withSheep: boolean): GameState => {
        const s = game(seed)
        const atk = put(s, "p1", VANILLA, 1)
        if (withSheep) put(s, "p1", SHEEP_T, 1)
        const blocker = put(s, "p2", VANILLA, 2)
        s.players.p1.hand = [OYAKO]
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        declareBlock(s, "p2", blocker.instanceId)
        act(s, "p2", { type: "pass" })
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "親子の絆を使用")
        let n = 0
        while (s.isFlashTiming && n++ < 10) act(s, s.priorityPlayer, { type: "pass" })
        return s
    }
    const s = battle("oyako-sheep", true)
    assert(s.phase === "main", "024：バトル終了時にアタックステップが終了する")
    assert(s.players.p1.life === 6, "024動く：[未の十二神皇グロリアス・シープ]がいるとボイドからコア1個がライフに置かれる")

    const s2 = battle("oyako-nosheep", false)
    assert(s2.phase === "main" && s2.players.p1.life === 5, "024動かない：シープがいなければアタックステップ終了だけでライフは増えない")
}

console.log("=== 9. BSC29-028 ブルーインパクト ===")
{
    const base = (seed: string, alex: string | null): GameState => {
        const s = game(seed)
        if (alex !== null) put(s, "p1", alex, 1)
        put(s, "p2", VANILLA, 1) // コスト1（最低）
        put(s, "p2", NOA_T, 1) // コスト3
        s.players.p1.hand = [BLUEIMPACT]
        s.players.p1.trashCards = [NEXUS_T, NEXUS_T, NEXUS_T, NEXUS_T]
        return s
    }
    const s = base("blue-ok", ALEX_T)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ブルーインパクトをメイン使用")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA) && s.players.p2.field.spirits.some((sp) => sp.cardId === NOA_T), "028-e1：最もコストの低い相手のスピリットを破壊")
    assert(s.players.p1.field.nexuses.length >= 1, "028-e1動く：「巨人大帝アレクサンダー」がいるとトラッシュのネクサスを配置できる")

    const s2 = base("blue-x", ALEX_X_T)
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.field.nexuses.length === 0, "028-e1動かない：名前が完全一致でない（アレクサンダーX）なら配置しない（Q29708）")

    const s3 = base("blue-none", null)
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p1.field.nexuses.length === 0 && !s3.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "028-e1：アレクサンダーなしでも破壊だけは行う")

    const s4 = game("blue-flash")
    const mine = put(s4, "p1", VANILLA, 1)
    const bp0 = mine.tempBpBuff
    s4.players.p1.hand = [BLUEIMPACT]
    assert(handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(mine.tempBpBuff === bp0 + 3000 || s4.players.p1.field.spirits.some((sp) => sp.tempBpBuff >= 3000), "028-e2：このターン中スピリット1体のBPが+3000される")
}

console.log("=== 10. LM16-08 バトルスキー先生のバトスピ講座！ ===")
{
    const s = game("ski-deploy")
    const sp = put(s, "p1", DIANA, 1) // Lv1（最高Lv3）
    s.players.p1.hand = [SKI]
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "ネクサスを配置")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === SKI), "ネクサスが配置される")
    refreshLevelAsOverrides(s)
    assert(currentLevel(sp).level === 3, "e1：配置時に自分のスピリット1体を最高Lvとして扱う")

    // e2（Lv2）：相手の効果で自分のスピリットが破壊されたとき、ボイドからリザーブへコア+1
    const s2 = game("ski-e2")
    s2.players.p1.field.nexuses.push(createInstance(SKI, s2.turn, 1)) // Lv2
    const mine = put(s2, "p1", VANILLA, 0) // コア0＝破壊されたコアの戻りでリザーブが増えない
    const r0 = s2.players.p1.reserve
    destroySpirit(s2, "p1", mine.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.reserve === r0 + 1, "e2動く：相手の効果で自分のスピリットが破壊されるとリザーブにコア+1")

    const s3 = game("ski-e2-own")
    s3.players.p1.field.nexuses.push(createInstance(SKI, s3.turn, 1))
    const mine3 = put(s3, "p1", VANILLA, 0)
    const r3 = s3.players.p1.reserve
    destroySpirit(s3, "p1", mine3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s3.players.p1.reserve === r3, "e2動かない：自分の効果での破壊では置かない")

    const s4 = game("ski-e2-lv1")
    s4.players.p1.field.nexuses.push(createInstance(SKI, s4.turn, 0)) // Lv1
    const mine4 = put(s4, "p1", VANILLA, 0)
    const r4 = s4.players.p1.reserve
    destroySpirit(s4, "p1", mine4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s4.players.p1.reserve === r4, "e2動かない：Lv1では発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1838）")
