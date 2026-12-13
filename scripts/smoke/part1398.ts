// smoke パート1398（BS32 u09：黄8枚 BS32-039〜045, BS32-060 / N3 magicAs / F16 redirectUsedMagic / F17 setBurstFromHand(tegamoto)）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveCost } from "../../shared/cost"

const CHAARU = "BS32-039" // 戦国姫 茶亞琉（F16 + reviveOnDestroy）
const YUKIGIRL = "BS32-040" // 雪ガール（N3 magicAs + ライフ2以下でアタックステップ終了）
const KINSHACHI = "BS32-041" // キンしゃち（聖命 + Lv2聖命はアルティメットからブロックされない）
const BOKUBOKU = "BS32-042" // 琵琶剣士ぼくぼく（N3 magicAs + BP-4000して0破壊）
const KUZUHA = "BS32-043" // 戦国姫 葛葉（起導：全色 + Lv2手元バーストセット F17）
const NUE = "BS32-044" // 妖戒獣ヌエ（Lv1-2 主君/家臣に聖命付与 + Lv3 ライフ追加1減）
const KUON = "BS32-045" // 戦国姫 久遠（Sバースト + 起導で1色マジック全回収 + Lv2マジック使用時BP-10000）
const HIMENEKO = "BS32-060" // ヒメネコ（ブレイヴ・合体時ブロックコスト2 + ソウルコア時1ドロー）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス
const KOBO_SPIRIT = "BS03-054" // Lv2【光芒】持ち
const YELLOW_MAGIC = "BS16-081" // マジック・オブ・オズ（黄マジック・フラッシュ）
const RED_MAGIC = "BS01-118" // フレイムダンス（赤マジック・フラッシュ）

const TEST_FIELD_FLASH_MAGIC = "TEST-BS32-U09-FIELD-MAGIC"
const TEST_NESTED_MAGIC = "TEST-BS32-U09-NESTED-MAGIC"
const TEST_MAGIC_IMMUNE = "TEST-BS32-U09-MAGIC-IMMUNE"
const TEST_SPIRIT_IMMUNE = "TEST-BS32-U09-SPIRIT-IMMUNE"
const TEST_DESTROY_MAGIC = "TEST-BS32-U09-DESTROY-MAGIC"

console.log("=== 前提: カード定義確認 ===")
{
    assert(getCard(CHAARU).name === "戦国姫 茶亞琉", "039確認")
    assert(getCard(YUKIGIRL).name === "雪ガール" && getCard(YUKIGIRL).type === "spirit", "040確認")
    assert(getCard(KINSHACHI).name === "キンしゃち", "041確認")
    assert(getCard(BOKUBOKU).name === "琵琶剣士ぼくぼく" && getCard(BOKUBOKU).type === "spirit", "042確認")
    assert(getCard(KUZUHA).name === "戦国姫 葛葉", "043確認")
    assert(getCard(NUE).name === "妖戒獣ヌエ", "044確認")
    assert(getCard(KUON).name === "戦国姫 久遠", "045確認")
    assert(getCard(HIMENEKO).name === "ヒメネコ" && getCard(HIMENEKO).type === "brave", "060確認")
    assert(getCard(KOBO_SPIRIT).effects.some((e) => e.kind === "keyword" && e.keyword === "kobo"), "光芒持ち確認")

    const baseMagic = getCard(YELLOW_MAGIC)
    // テスト用フラッシュ場置きマジック（Q5430検証用）
    CARD_DB.set(TEST_FIELD_FLASH_MAGIC, {
        ...baseMagic,
        cardId: TEST_FIELD_FLASH_MAGIC,
        name: "テスト場置きフラッシュマジック",
        cost: 1,
        reduction: [],
        flash: true,
        effects: [
            {
                id: `${TEST_FIELD_FLASH_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "placeSelfOnField" },
            },
        ],
    })

    // テスト用入れ子マジック：自分のスピリットを破壊→破壊時効果で手札の別マジックを無償使用（実経路での入れ子＋保存則維持）
    CARD_DB.set(TEST_NESTED_MAGIC, {
        ...baseMagic,
        cardId: TEST_NESTED_MAGIC,
        name: "テスト入れ子マジック",
        cost: 1,
        reduction: [],
        flash: true,
        effects: [
            {
                id: `${TEST_NESTED_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: {
                    type: "sequence",
                    actions: [
                        { type: "destroy", side: "own", count: 1, filter: { color: "red" } },
                        { type: "settleDerived" },
                    ],
                },
            },
        ],
    })
    // 上の入れ子テストで破壊されたときに手札から別マジックを無償使用するスピリット
    const baseSpiritForNest = getCard(VANILLA)
    CARD_DB.set("TEST-BS32-U09-NEST-TRIGGER", {
        ...baseSpiritForNest,
        cardId: "TEST-BS32-U09-NEST-TRIGGER",
        name: "テスト入れ子誘発スピリット",
        effects: [
            {
                id: "TEST-BS32-U09-NEST-TRIGGER-e1",
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "magicFreeUseFromHandOrTegamoto", handOnly: true },
            },
        ],
    })
    CARD_DB.get(TEST_NESTED_MAGIC)!.effects = [
        {
            id: `${TEST_NESTED_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: {
                type: "sequence",
                actions: [
                    { type: "destroy", side: "own", count: 1, filter: { nameContains: "テスト入れ子誘発スピリット" } },
                    { type: "settleDerived" },
                ],
            },
        },
    ]

    // テスト用破壊マジック（茶亞琉 reviveOnDestroy 検証用）
    CARD_DB.set(TEST_DESTROY_MAGIC, {
        ...baseMagic,
        cardId: TEST_DESTROY_MAGIC,
        name: "テスト破壊マジック",
        colors: ["red"],
        cost: 1,
        reduction: [],
        flash: true,
        effects: [
            {
                id: `${TEST_DESTROY_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    })

    // テスト用耐性スピリット（Q5438 二重耐性検証用）
    const baseSpirit = getCard(VANILLA)
    CARD_DB.set(TEST_MAGIC_IMMUNE, {
        ...baseSpirit,
        cardId: TEST_MAGIC_IMMUNE,
        name: "マジック耐性スピリット",
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [
            {
                id: `${TEST_MAGIC_IMMUNE}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    against: ["magic"],
                },
            },
        ],
    })
    CARD_DB.set(TEST_SPIRIT_IMMUNE, {
        ...baseSpirit,
        cardId: TEST_SPIRIT_IMMUNE,
        name: "スピリット耐性スピリット",
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [
            {
                id: `${TEST_SPIRIT_IMMUNE}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    against: ["spirit"],
                },
            },
        ],
    })
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

function enterAttackAndAttack(s: GameState, attackerId: string): void {
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
}

function answerYesNo(s: GameState, accept: boolean): void {
    const c = s.pendingChoice
    assert(c !== null && c.kind === "option", `任意選択待ちが出ている（実際=${c?.kind}）`)
    if (!c) return
    if (accept) {
        const yes = c.options?.find((o) => o !== "いいえ" && !o.includes("しない")) ?? c.options![0]!
        assert(act(s, c.pid, { type: "resolveChoice", option: yes }) === null, "任意YES")
    } else {
        const no = c.options?.find((o) => o === "いいえ" || o.includes("しない"))
        assert(act(s, c.pid, no !== undefined ? { type: "resolveChoice", option: no } : { type: "resolveChoice" }) === null, "任意NO")
    }
}

console.log("=== 1. BS32-039 戦国姫 茶亞琉（F16 + 場置き + 入れ子/2連発 + reviveOnDestroy） ===")
{
    // 1a. アタックステップ中、手札から使ったマジックを手元に置ける（任意YES）
    const s = game("c1a", true)
    const chaaru = put(s, "p1", CHAARU, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YELLOW_MAGIC]
    enterAttackAndAttack(s, chaaru.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "p1マジック使用")
    while (s.pendingChoice && s.pendingChoice.kind === "target") {
        act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
    }
    answerYesNo(s, true)
    assert(s.players.p1.tegamoto.includes(YELLOW_MAGIC), "使用したマジックが手元に置かれた")
    assert(!s.players.p1.trashCards.includes(YELLOW_MAGIC), "トラッシュには行かない")
}
{
    // 1b. 不発ケース：手元から使用（fromHandOnly）／任意NO
    const s = game("c1b", true)
    const chaaru = put(s, "p1", CHAARU, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [YELLOW_MAGIC]
    enterAttackAndAttack(s, chaaru.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, fromTegamoto: true }) === null, "手元からマジック使用")
    while (s.pendingChoice && s.pendingChoice.kind === "target") {
        act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
    }
    assert(s.pendingChoice === null, "手元から使用した場合は茶亞琉が発火しない（fromHandOnly）")
    assert(s.players.p1.trashCards.includes(YELLOW_MAGIC), "手元から使用したマジックはトラッシュへ行く")
    assert(s.players.p1.tegamoto.length === 0, "手元には戻らない")

    // 任意NOならトラッシュへ行く
    s.players.p1.hand = [YELLOW_MAGIC]
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス2")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "手札からマジック使用")
    while (s.pendingChoice && s.pendingChoice.kind === "target") {
        act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
    }
    answerYesNo(s, false)
    assert(s.players.p1.tegamoto.length === 0, "NOなら手元に行かない")
    assert(s.players.p1.trashCards.filter((id) => id === YELLOW_MAGIC).length === 2, "NOならトラッシュへ行く")
}
{
    // 1c. 場置きマジックを手元に置ける（Q5430: includeFieldPlaced）
    const s = game("c1c", false)
    const chaaru = put(s, "p1", CHAARU, 1)
    s.players.p1.hand = [TEST_FIELD_FLASH_MAGIC]
    enterAttackAndAttack(s, chaaru.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "場置きマジック使用")
    assert(s.players.p1.tegamoto.includes(TEST_FIELD_FLASH_MAGIC), "場置きマジックも手元に移動する（Q5430）")
    assert(s.players.p1.field.magics.length === 0, "フィールドのマジック欄からは取り除かれる")
}
{
    // 1d. 入れ子マジック使用＋同名2連発で magicUseId が取り違えないこと（F16重要ケース）
    // 同名2連発：1枚目を手元へ、2枚目をトラッシュへ
    const s2 = game("c1d-twice", true)
    const ch2 = put(s2, "p1", CHAARU, 1)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [YELLOW_MAGIC, YELLOW_MAGIC]
    enterAttackAndAttack(s2, ch2.instanceId)
    assert(act(s2, "p2", { type: "pass" }) === null, "防御側パス1")
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "同名1枚目使用")
    while (s2.pendingChoice) {
        const c = s2.pendingChoice
        if (c.kind === "target") act(s2, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        else if (c.kind === "option") answerYesNo(s2, true)
        else break
    }
    assert(act(s2, "p2", { type: "pass" }) === null, "防御側パス2")
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "同名2枚目使用")
    while (s2.pendingChoice) {
        const c = s2.pendingChoice
        if (c.kind === "target") act(s2, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        else if (c.kind === "option") answerYesNo(s2, false)
        else break
    }
    assert(s2.players.p1.tegamoto.filter((id) => id === YELLOW_MAGIC).length === 1, "同名1枚目が手元")
    assert(s2.players.p1.trashCards.filter((id) => id === YELLOW_MAGIC).length === 1, "同名2枚目がトラッシュ")

    // 入れ子ケース：外側のマジック解決中に内側のマジックを効果使用（magicsInUse が2段積まれる）
    // 内側は NO → トラッシュ、外側は YES → 手元（magicUseId で取り違えないこと）
    const sNested = game("c1d-nested", true)
    const chN = put(sNested, "p1", CHAARU, 1)
    put(sNested, "p1", "TEST-BS32-U09-NEST-TRIGGER", 1)
    put(sNested, "p2", VANILLA, 1)
    sNested.players.p1.hand = [TEST_NESTED_MAGIC, YELLOW_MAGIC]
    enterAttackAndAttack(sNested, chN.instanceId)
    assert(act(sNested, "p2", { type: "pass" }) === null, "入れ子: 防御側パス")
    assert(act(sNested, "p1", { type: "castMagic", handIndex: 0 }) === null, "入れ子: 外側マジック使用")
    let chaaruCount = 0
    let guard = 20
    while (sNested.pendingChoice && guard-- > 0) {
        const c = sNested.pendingChoice
        if (c.kind === "card") {
            act(sNested, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices![0]! })
        } else if (c.kind === "target") {
            act(sNested, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        } else if (c.kind === "option") {
            const opts = c.options ?? []
            const isHandPick = opts.some((o) => o.startsWith("手札："))
            if (isHandPick) {
                act(sNested, c.pid, { type: "resolveChoice", option: opts[0]! })
            } else {
                chaaruCount++
                // 1回目(内側)は NO、2回目(外側)は YES
                answerYesNo(sNested, chaaruCount === 2)
            }
        } else {
            break
        }
    }
    assert(chaaruCount === 2, `入れ子で茶亞琉の任意選択が2回発火（実際=${chaaruCount}）`)
    assert(sNested.players.p1.trashCards.includes(YELLOW_MAGIC), "入れ子: 内側はNOでトラッシュ")
    assert(sNested.players.p1.tegamoto.includes(TEST_NESTED_MAGIC), "入れ子: 外側はYESで手元")
    assert(!sNested.players.p1.tegamoto.includes(YELLOW_MAGIC), "入れ子: 内側が誤って手元に行っていない")
}
{
    // 1e. 茶亞琉 Lv2 reviveOnDestroy（相手効果破壊で疲労残存 / Lv1は破壊される）
    const s = game("c1e", false)
    const chLv2 = put(s, "p1", CHAARU, 2)
    s.players.p2.hand = [TEST_DESTROY_MAGIC]
    enterAttackAndAttack(s, chLv2.instanceId)
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手が破壊マジック使用")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === chLv2.instanceId && x.isRested), "Lv2茶亞琉は相手効果破壊時に疲労状態で残る")

    const sLv1 = game("c1e-lv1", false)
    const chLv1 = put(sLv1, "p1", CHAARU, 1)
    sLv1.players.p2.hand = [TEST_DESTROY_MAGIC]
    enterAttackAndAttack(sLv1, chLv1.instanceId)
    assert(act(sLv1, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手が破壊マジック使用(Lv1)")
    assert(!sLv1.players.p1.field.spirits.some((x) => x.instanceId === chLv1.instanceId), "Lv1茶亞琉は破壊される")
}

console.log("=== 2. BS32-040 雪ガール（N3 magicAs + ライフ2以下アタックステップ終了 + 光芒 + 茶亞琉） ===")
{
    // 2a. メインステップでスピリットとして通常召喚できる
    const s = game("c2a", false)
    s.players.p1.hand = [YUKIGIRL]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "雪ガール召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === YUKIGIRL), "雪ガールをスピリットとして召喚できる")
}
{
    // 2b. フラッシュでマジックとして使用、ライフ2以下ならバトル終了時にアタックステップ終了（次ターンへ遷移）
    const s = game("c2b", false)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.life = 2
    s.players.p2.hand = [YUKIGIRL]
    enterAttackAndAttack(s, atk.instanceId)
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "p2が雪ガールをマジック使用")
    assert(s.players.p2.trashCards.includes(YUKIGIRL), "使用後の雪ガールはトラッシュへ")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.turn === 4 && s.turnPlayer === "p2", `ライフ2以下で雪ガール使用→バトル終了時にアタックステップ終了し次ターンへ（turn=${s.turn}, player=${s.turnPlayer}）`)
}
{
    // 2c. ライフ3以上ではアタックステップ終了しない
    const s = game("c2c", false)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.life = 4
    s.players.p2.hand = [YUKIGIRL]
    enterAttackAndAttack(s, atk.instanceId)
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "p2が雪ガールをマジック使用(ライフ4)")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.turn === 3 && s.phase === "attack", `ライフ3以上ではアタックステップが継続する（実際=${s.phase}）`)
}
{
    // 2d. 【光芒】アタック中のバトルでマジック使用した雪ガールがバトル終了時に手札へ戻る（Q5429）
    const s = game("c2d-kobo", false)
    const kobo = put(s, "p1", KOBO_SPIRIT, 3) // Lv2【光芒】
    s.players.p1.life = 5
    s.players.p1.hand = [YUKIGIRL]
    enterAttackAndAttack(s, kobo.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "p1雪ガールをマジック使用")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス2")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.hand.includes(YUKIGIRL), "【光芒】でマジック使用した雪ガールが手札に戻る（Q5429）")
}
{
    // 2e. 茶亞琉がいるときに雪ガールを手札からマジック使用→手元に置ける
    const s = game("c2e-chaaru", false)
    const chaaru = put(s, "p1", CHAARU, 1)
    s.players.p1.hand = [YUKIGIRL]
    enterAttackAndAttack(s, chaaru.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "p1雪ガールをマジック使用")
    assert(s.players.p1.tegamoto.includes(YUKIGIRL), "茶亞琉の効果で雪ガールを手元に置ける")
}

console.log("=== 3. BS32-041 キンしゃち（【聖命】 + Lv2アルティメットブロック不可） ===")
{
    // 3a. Lv2キンしゃちのアタックはアルティメットでブロックできない・ライフ減少で聖命回復
    const s = game("c3a", false)
    const kin = put(s, "p1", KINSHACHI, 2) // Lv2
    const ult = put(s, "p2", ULTIMATE, 1)
    s.players.p1.life = 3
    s.players.p2.life = 5
    enterAttackAndAttack(s, kin.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "block", instanceId: ult.instanceId }) !== null, "Lv2キンしゃちはアルティメットからブロックされない")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 4, `【聖命】でライフ+1（実際=${s.players.p1.life}）`)
    assert(s.players.p2.life === 4, "相手ライフ-1")

    // 3b. Lv1キンしゃちはアルティメットでブロック可能
    const s2 = game("c3b", false)
    const kin1 = put(s2, "p1", KINSHACHI, 1) // Lv1
    const ult2 = put(s2, "p2", ULTIMATE, 1)
    enterAttackAndAttack(s2, kin1.instanceId)
    assert(act(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s2, "p2", { type: "block", instanceId: ult2.instanceId }) === null, "Lv1ではアルティメットでブロックできる")
}

console.log("=== 4. BS32-042 琵琶剣士ぼくぼく（N3 magicAs + BP-4000 0破壊 + 二重耐性 Q5438） ===")
{
    // 4a. BP4000以下を破壊 / BP6000は破壊されない
    const s = game("c4a", true)
    const atk = put(s, "p1", VANILLA, 1)
    const small = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", KUON, 1) // BP6000
    s.players.p1.hand = [BOKUBOKU, BOKUBOKU]
    enterAttackAndAttack(s, atk.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス1")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼく1枚目使用")
    assert(s.pendingChoice?.kind === "target", "対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: small.instanceId }) === null, "BP1000を選択")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === small.instanceId), "BP1000はBP0になって破壊される")

    // 2枚目は相手がbig 1体のみなので自動対象解決される
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス2")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼく2枚目使用")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: big.instanceId }) === null, "BP6000を選択")
    }
    const bigAfter = s.players.p2.field.spirits.find((x) => x.instanceId === big.instanceId)
    assert(bigAfter !== undefined && effectiveBp(s, "p2", bigAfter) === 2000, "BP6000はBP2000になって残る")
}
{
    // 4b. 二重耐性（Q5438）：マジック耐性単体にもスピリット耐性単体にも効かない
    const sM = game("c4b-magic-resist", false)
    const atkM = put(sM, "p1", VANILLA, 1)
    const mImm = put(sM, "p2", TEST_MAGIC_IMMUNE, 1)
    sM.players.p1.hand = [BOKUBOKU]
    enterAttackAndAttack(sM, atkM.instanceId)
    assert(act(sM, "p2", { type: "pass" }) === null, "p2パス(マジック耐性)")
    assert(act(sM, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼく使用(マジック耐性)")
    assert(sM.players.p2.field.spirits.some((x) => x.instanceId === mImm.instanceId), "マジック耐性スピリットには効かない")

    const sS = game("c4b-spirit-resist", false)
    const atkS = put(sS, "p1", VANILLA, 1)
    const sImm = put(sS, "p2", TEST_SPIRIT_IMMUNE, 1)
    sS.players.p1.hand = [BOKUBOKU]
    enterAttackAndAttack(sS, atkS.instanceId)
    assert(act(sS, "p2", { type: "pass" }) === null, "p2パス(スピリット耐性)")
    assert(act(sS, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼく使用(スピリット耐性)")
    assert(sS.players.p2.field.spirits.some((x) => x.instanceId === sImm.instanceId), "スピリット耐性スピリットには効かない（Q5438）")
}
{
    // 4c. 久遠Lv2がいる状態でぼくぼくをマジック使用すると ownMagicUsed が発火してBP-10000が乗る
    const s = game("c4c-kuon-trigger", false)
    const kuon = put(s, "p1", KUON, 2) // Lv2
    const opp = put(s, "p2", KUON, 1) // BP6000
    s.players.p1.hand = [BOKUBOKU]
    enterAttackAndAttack(s, kuon.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼく使用")
    const oppAfter = s.players.p2.field.spirits.find((x) => x.instanceId === opp.instanceId)
    assert(oppAfter !== undefined, "久遠のBP-10000は破壊効果ではないので残る")
    assert(effectiveBp(s, "p2", oppAfter!) === 0, `ぼくぼく(-4000)＋久遠(-10000)でBP0（実際=${effectiveBp(s, "p2", oppAfter!)}）`)
}

console.log("=== 5. BS32-043 戦国姫 葛葉（起導：全色 + F17 手元バーストセット）＆ 7. BS32-045 戦国姫 久遠 ===")
{
    // 5a + 7b. 葛葉Lv2アタック時：【起導：全色】で久遠を発動（ライフ+1 + 黄マジック全回収（雪ガール含む）+ 召喚）＆ 手元からバーストセット（F17）
    const s = game("c5a-kido-kuon-f17", true)
    const kuzuha = put(s, "p1", KUZUHA, 3) // 起導でソウルコア1個をトラッシュに置いた後も Lv2(2コア)を維持
    putSoulCoreOn(s, "p1", kuzuha)
    placeBurst(s, "p1", KUON)
    s.players.p1.life = 3
    s.players.p1.trashCards = [YELLOW_MAGIC, YUKIGIRL, RED_MAGIC, VANILLA]
    s.players.p1.tegamoto = [KUON, VANILLA]

    enterAttackAndAttack(s, kuzuha.instanceId)
    let safety = 20
    while (s.pendingChoice && safety-- > 0) {
        const c = s.pendingChoice
        if (c.kind === "option") {
            const opts = c.options ?? []
            const kido = opts.find((o) => o.includes("起導"))
            const yellow = opts.find((o) => o === "yellow" || o.includes("黄"))
            const yes = opts.find((o) => o !== "いいえ" && !o.includes("しない"))
            const pick = kido ?? yellow ?? yes ?? opts[0]!
            assert(act(s, c.pid, { type: "resolveChoice", option: pick }) === null, `選択肢(${pick})`)
        } else if (c.kind === "card") {
            assert(act(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices![0]! }) === null, "カード選択")
        } else if (c.kind === "target") {
            assert(act(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "対象選択")
        } else {
            break
        }
    }
    assert(s.players.p1.life === 4, `久遠Sバーストでライフ+1（実際=${s.players.p1.life}）`)
    assert(s.players.p1.hand.includes(YELLOW_MAGIC), "起導発動で黄マジック回収")
    assert(s.players.p1.hand.includes(YUKIGIRL), "起導発動で雪ガールもマジックカードとして回収（N3）")
    assert(!s.players.p1.hand.includes(RED_MAGIC), "他色マジックは回収されない")
    assert(!s.players.p1.hand.includes(VANILLA), "非マジックは回収されない")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KUON), "久遠がコストを支払わず召喚された")
    assert(s.players.p1.burst === KUON, "葛葉Lv2のF17で手元の久遠がバーストセットされた")
    assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === VANILLA, "手元から久遠のみ移動しバニラが残る")
}
{
    // 5b. 不発ケース：葛葉Lv1ではF17は発火しない／ソウルコア無しでは起導不可
    const s = game("c5b-lv1", true)
    const kuzuha = put(s, "p1", KUZUHA, 1) // Lv1、ソウルコア無し
    s.players.p1.tegamoto = [KUON]
    placeBurst(s, "p1", KUON)
    enterAttackAndAttack(s, kuzuha.instanceId)
    assert(s.pendingChoice === null, "Lv1かつソウルコア無しでは起導も手元セットも発火しない")
    assert(s.players.p1.tegamoto.includes(KUON), "手元のカードはそのまま")
}
{
    // 7a. 久遠Sバースト通常発動（相手アタック後）：ライフ+1＋召喚、マジック回収は起きない
    const s = game("c7a-normal-burst", false)
    s.turnPlayer = "p2"
    const oppAtk = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", KUON)
    s.players.p1.life = 3
    s.players.p1.trashCards = [YELLOW_MAGIC]
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(s.players.p1.life === 4, "通常発動でもライフ+1")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KUON), "通常発動でも召喚される")
    assert(!s.players.p1.hand.includes(YELLOW_MAGIC), "起導でないのでマジック回収は起きない")
}

console.log("=== 6. BS32-044 妖戒獣ヌエ（Lv1-2 主君/家臣に聖命付与 + Lv3 ライフ追加1減） ===")
{
    // 6a. Lv1-2 ヌエ：系統「家臣」の雪ガールに聖命付与されライフ回復、非家臣バニラは回復しない
    const s = game("c6a", false)
    put(s, "p1", NUE, 1) // Lv1
    const yuki = put(s, "p1", YUKIGIRL, 1) // 家臣
    const van = put(s, "p1", VANILLA, 1) // 非家臣
    s.players.p1.life = 3
    s.players.p2.life = 5
    enterAttackAndAttack(s, yuki.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 4, `Lv1ヌエで家臣に聖命付与→ライフ+1（実際=${s.players.p1.life}）`)
    assert(s.players.p2.life === 4, "Lv1なので追加ライフ減は起きない")

    // 非家臣アタック
    assert(act(s, "p1", { type: "attack", instanceId: van.instanceId }) === null, "非家臣アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス2")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス2")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける2")
    assert(s.players.p1.life === 4, "非主君/家臣には聖命が付与されない")
}
{
    // 6b. Lv3 ヌエ：系統「家臣」がライフを減らすと相手ライフ追加1減（計2減）、Lv3なので聖命付与は無し
    const s = game("c6b", false)
    put(s, "p1", NUE, 3) // Lv3
    const yuki = put(s, "p1", YUKIGIRL, 1) // 家臣
    s.players.p1.life = 3
    s.players.p2.life = 5
    enterAttackAndAttack(s, yuki.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 3, `Lv3ヌエで相手ライフ追加1減（5→3、実際=${s.players.p2.life}）`)
    assert(s.players.p1.life === 3, "Lv3なので聖命付与は消えている")
}

console.log("=== 8. BS32-060 ヒメネコ（合体時ブロックコスト2 + ソウルコア時1ドロー） ===")
{
    // 8a. 合体アタック時：ソウルコアありで1ドロー、相手リザーブ1個ではブロック不可
    const s = game("c8a", false)
    const baseSp = put(s, "p1", KINSHACHI, 1) // コスト4以上
    const brave = createInstance(HIMENEKO, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    baseSp.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    putSoulCoreOn(s, "p1", baseSp)
    refreshLevelAsOverrides(s)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.reserve = 1
    const handBefore = s.players.p1.hand.length

    enterAttackAndAttack(s, baseSp.instanceId)
    assert(s.players.p1.hand.length === handBefore + 1, "ソウルコアありでアタック時1ドロー")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "相手リザーブ1個ではブロックできない")
}
{
    // 8b. ソウルコアなしではドローしない、相手リザーブ2個あればトラッシュに2個置いてブロック可能
    const s = game("c8b", false)
    const baseSp = put(s, "p1", KINSHACHI, 1)
    const brave = createInstance(HIMENEKO, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    baseSp.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.reserve = 3
    const handBefore = s.players.p1.hand.length

    enterAttackAndAttack(s, baseSp.instanceId)
    assert(s.players.p1.hand.length === handBefore, "ソウルコアなしではドローしない")
    assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(act(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "リザーブ2個トラッシュでブロック可能")
    assert(s.players.p2.reserve === 1, `ブロック時にリザーブから2個トラッシュへ（3→1、実際=${s.players.p2.reserve}）`)
}

console.log("=== 9. 種別で絞るコスト変更：マジックとして使うときと召喚するときで分かれる ===")
{
    const s = createGame("1398-cost", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.turnPlayer = "p1"
    s.turn = 3
    s.phase = "attack"
    s.battle = null
    const yuki = getCard("BS32-040")
    const asMagic = (): number => effectiveCost(s, "p2", yuki, false, [], false, true, false, undefined, undefined, true)
    const asSummon = (): number => effectiveCost(s, "p2", yuki)
    s.players.p1.field = { ...s.players.p1.field, spirits: [], nexuses: [] }
    s.players.p2.field = { ...s.players.p2.field, spirits: [], nexuses: [] }
    const [m0, s0] = [asMagic(), asSummon()]
    s.players.p1.field.nexuses.push(createInstance("BS02-086", 1, 1))
    assert(asMagic() === m0 + 1, `BS02-086：マジックとして使うと1コスト余分（${m0}→${asMagic()}）`)
    assert(asSummon() === s0, "BS02-086：召喚するときは余分が掛からない")
}

console.log("=== 10. 相手の手札の「マジックカード」の破棄に、マジックとしても扱うスピリットカードも当たる ===")
{
    const s = createGame("1398-discard", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    s.players.p2.hand = [VANILLA, YUKIGIRL]
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1, cardTypeFilter: "magic", chooserIsSource: true })
    assert(JSON.stringify(s.players.p2.hand) === JSON.stringify([VANILLA]), `雪ガールだけが破棄される（残り ${s.players.p2.hand.join("・")}）`)
    assert(s.players.p2.trashCards.includes(YUKIGIRL), "雪ガールはトラッシュへ")
}

console.log("ALL PASSED (part1398)")
