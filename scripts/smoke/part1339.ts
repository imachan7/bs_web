// smoke パート1339（BSC18-u04 歌基盤：新部品 F18＝【タイプ：歌】の印（CardData.typeTags・CardPick.typeTag・
// カウンタ ownFieldMagics）、F19＝場のマジックを選んで動かす（moveCards from:"fieldMagic"）、F20＝使い終えたマジックを
// 置く前の確認（placeSelfOnField ask）、F21＝BP合計までの指定（designate budget）。あわせて detachOpponentBrave の hostKinds。issue #1071）
import { act, assert, createGame, createInstance, destroySpirit, effectiveBp, fireSummonTrigger, fireTrigger, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart, timedHas } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"

const MIRIA = "BSC18-008" // ［イノセントウェーブ］ミリア・サンデー（Lv1 コア1）
const FONNINA = "BSC18-009" // ［スプラッシュダンサー］フォンニーナ（Lv2 コア2）
const CATHY = "BSC18-025" // ［極北の女王］キャシー・レイム（Lv2 コア2）
const NEI = "BSC18-026" // ネイ・ランテイル
const IVY = "BSC18-027" // 027（トワイライトゴシック・アタック時に手札へ戻す）
const HEALING = "BSC18-042" // ヒーリングメロディ（歌・フラッシュ）
const ANGEL = "BSC18-043" // いたずらエンジェル（歌・メイン）
const CUTE = "BSC18-044" // キュート×キュート（歌・メイン）
const DIVA = "BSC18-045" // ディーバシンフォニー（歌・フラッシュ）
const FLAMEFIELD = "BS19-099" // フレイムフィールド（場に残る、歌ではないマジック）
const WENDY = "BSC18-016" // ウェンディ・ケイト（詩姫・コスト1）
const VANILLA = "BS01-002" // ロクケラトプス（BP1000・バニラ）
const HADES = "BS01-031" // デス・ハーデス（BP4000・バニラ）
const MERCURY = "BS29-065" // 水星神剣マーキュリーブレイド（合体条件：コスト5以上のアルティメット）
const ULT = "TEST-U04" // BP6000・コスト6 のアルティメット（偽）
const BP7K = "TEST-U04B" // BP7000 のスピリット（偽）
const lv = (bp: number) => [{ level: 1, cores: 1, bp }, { level: 2, cores: 2, bp }, { level: 3, cores: 3, bp }]
CARD_DB.set(ULT, { ...getCard(VANILLA), cardId: ULT, name: "テストアルティメット", type: "ultimate", cost: 6, levels: lv(6000) } as never)
CARD_DB.set(BP7K, { ...getCard(VANILLA), cardId: BP7K, name: "テストBP7000", levels: lv(7000) })

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [HEALING, ANGEL, CUTE, DIVA]) assert(getCard(id).typeTags?.includes("歌") === true && getCard(id).type === "magic", `${id} は【タイプ：歌】のマジック`)
    assert(getCard(FLAMEFIELD).type === "magic" && getCard(FLAMEFIELD).typeTags === undefined, "フレイムフィールドは歌でないマジック")
    assert(getCard(MIRIA).team?.includes("アブソリューツ") === true && getCard(FONNINA).team?.includes("アブソリューツ") === true, "008・009 はアブソリューツ")
    assert(getCard(CATHY).team?.includes("トワイライトゴシック") === true && getCard(NEI).team?.includes("トワイライトゴシック") === true, "025・026 はトワイライトゴシック")
    assert(getCard(WENDY).family.includes("詩姫") && getCard(WENDY).cost === 1, "ウェンディ・ケイトは詩姫・コスト1")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeMagic(s: GameState, pid: PlayerId, cardId: string): CardInstance {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    return inst
}

function effectAction(cardId: string, effectId: string): EffectAction {
    const e = (getCard(cardId).effects ?? []).find((x) => x.id === effectId) as unknown as { action: EffectAction }
    return e.action
}

const onField = (s: GameState, pid: PlayerId, cardId: string): boolean => s.players[pid].field.magics.some((m) => m.cardId === cardId)
const toAttackStep = (s: GameState): void => {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    refreshLevelAsOverrides(s)
}

console.log("=== F18 BSC18-025-3 自分の場に【歌】のマジックがあればさらに1枚引く／歌でないマジックだけなら引かない ===")
{
    const attackDraw = (seed: string, magic: string): number => {
        const s = game(seed)
        const cathy = put(s, "p1", CATHY, 2)
        placeMagic(s, "p1", magic)
        s.players.p1.hand = [VANILLA]
        fireTrigger(s, "p1", cathy, "onAttack")
        return s.players.p1.hand.length
    }
    assert(attackDraw("cathy-song", ANGEL) === 2, "引く→捨てる→歌があってもう1枚：手札 1→2")
    assert(attackDraw("cathy-nosong", FLAMEFIELD) === 1, "歌でないマジックだけなら 引く→捨てる：手札 1→1")
}

console.log("=== BSC18-025-2 トワイライトゴシックの自分のスピリットはお互いのアタックステップに BP+2000 ===")
{
    const s = game("cathy-aura")
    const cathy = put(s, "p1", CATHY, 1)
    const wendy = put(s, "p1", WENDY, 1)
    const bpOf = (i: CardInstance): number => effectiveBp(s, "p1", i)
    const before = bpOf(cathy)
    toAttackStep(s)
    assert(bpOf(cathy) === before + 2000, `自身は BP+2000（実際: ${before}→${bpOf(cathy)}）`)
    assert(bpOf(wendy) === 1000, "チームが違うスピリットは上がらない")
}

console.log("=== F19 BSC18-008-2 相手の場の【歌】のマジックを破棄し、相手のスピリットのコア1個をリザーブへ／歌でないマジックは選べない ===")
{
    const s = game("miria-song")
    const song = placeMagic(s, "p2", HEALING)
    placeMagic(s, "p2", FLAMEFIELD)
    const foe = put(s, "p2", HADES, 2)
    const reserve = s.players.p2.reserve
    const miria = put(s, "p1", MIRIA, 1)
    fireSummonTrigger(s, "p1", miria)
    assert(!s.players.p2.field.magics.includes(song) && s.players.p2.trashCards.includes(HEALING), "歌のマジックは相手のトラッシュへ")
    assert(onField(s, "p2", FLAMEFIELD), "歌でないマジックは残る")
    assert(foe.cores === 1 && s.players.p2.reserve === reserve + 1, "相手のスピリットのコア1個が相手のリザーブへ")

    const s2 = game("miria-nosong")
    placeMagic(s2, "p2", FLAMEFIELD)
    const foe2 = put(s2, "p2", HADES, 2)
    fireSummonTrigger(s2, "p1", put(s2, "p1", MIRIA, 1))
    assert(onField(s2, "p2", FLAMEFIELD) && s2.players.p2.trashCards.length === 0, "歌でないマジックだけなら何も破棄しない")
    assert(foe2.cores === 1, "コアは取り除く")
}

console.log("=== F19 BSC18-026-3 自分のフィールド／トラッシュの【歌】のマジックを手札に戻す ===")
{
    const s = game("nei-field")
    placeMagic(s, "p1", CUTE)
    s.players.p1.hand = []
    fireSummonTrigger(s, "p1", put(s, "p1", NEI, 1))
    assert(s.players.p1.hand.includes(CUTE) && !onField(s, "p1", CUTE), "フィールドの歌のマジックが手札へ")

    const s2 = game("nei-trash")
    s2.players.p1.trashCards = [ANGEL]
    s2.players.p1.hand = []
    fireSummonTrigger(s2, "p1", put(s2, "p1", NEI, 1))
    assert(s2.players.p1.hand.includes(ANGEL) && !s2.players.p1.trashCards.includes(ANGEL), "トラッシュの歌のマジックが手札へ")

    const s3 = game("nei-nosong")
    placeMagic(s3, "p1", FLAMEFIELD)
    s3.players.p1.trashCards = [FLAMEFIELD]
    s3.players.p1.hand = []
    fireSummonTrigger(s3, "p1", put(s3, "p1", NEI, 1))
    assert(s3.players.p1.hand.length === 0 && onField(s3, "p1", FLAMEFIELD), "歌でないマジックは戻せない")
}

console.log("=== BSC18-026-2 自分の詩姫が相手によって破壊されたとき、手札のネイを無償召喚（手札に2枚なら2枚とも。Q11597）／自分の効果では出ない ===")
{
    const s = game("nei-free")
    s.players.p1.hand = [NEI, NEI]
    const victim = put(s, "p1", WENDY, 1)
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === NEI).length === 2 && !s.players.p1.hand.includes(NEI), "2枚とも召喚された")

    const s2 = game("nei-own")
    s2.players.p1.hand = [NEI]
    const v2 = put(s2, "p1", WENDY, 1)
    destroySpirit(s2, "p1", v2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(NEI), "自分の効果で破壊されたときは出ない")

    const s3 = game("nei-notsongstress")
    s3.players.p1.hand = [NEI]
    const v3 = put(s3, "p1", VANILLA, 1)
    destroySpirit(s3, "p1", v3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.players.p1.hand.includes(NEI), "詩姫でないスピリットが破壊されたときは出ない")
}

console.log("=== BSC18-008-3 自分のアタックステップに詩姫が相手に破壊されたら、トラッシュのより低コストのスピリットを召喚（召喚時は発揮しない） ===")
{
    const s = game("miria-revive")
    const miria = put(s, "p1", MIRIA, 2)
    s.players.p1.trashCards = [WENDY, MIRIA]
    toAttackStep(s)
    destroySpirit(s, "p1", miria.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === WENDY), "コスト6より低いウェンディを召喚")
    assert(s.players.p1.field.spirits.every((sp) => sp.cardId !== MIRIA), "同じコスト6のミリアは召喚しない")

    const s2 = game("miria-main")
    const m2 = put(s2, "p1", MIRIA, 2)
    s2.players.p1.trashCards = [WENDY]
    destroySpirit(s2, "p1", m2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.trashCards.includes(WENDY), "メインステップでは発揮しない")
}

console.log("=== F19 対話：どちらから選ぶかを聞き、フィールドの歌のマジックは盤面の個体として選ぶ ===")
{
    const s = game("nei-ask", true)
    const cute = placeMagic(s, "p1", CUTE)
    placeMagic(s, "p1", ANGEL)
    placeMagic(s, "p1", FLAMEFIELD)
    s.players.p1.trashCards = [HEALING]
    s.players.p1.hand = []
    fireSummonTrigger(s, "p1", put(s, "p1", NEI, 1))
    assert(s.pendingChoice?.options?.includes("発動する") === true, "「できる」の確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    assert(s.pendingChoice?.options?.includes("フィールドから選ぶ") === true && s.pendingChoice.options.includes("トラッシュから選ぶ"), "フィールド／トラッシュのどちらから選ぶかを聞く")
    assert(act(s, "p1", { type: "resolveChoice", option: "フィールドから選ぶ" }) === null, "フィールドを選ぶ")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2 && s.pendingChoice.candidates.includes(cute.instanceId), "候補は歌のマジック2枚の個体（歌でないマジックは入らない）")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: cute.instanceId }) === null, "キュート×キュートを選ぶ")
    assert(s.players.p1.hand.includes(CUTE) && onField(s, "p1", ANGEL) && s.players.p1.trashCards.includes(HEALING), "選んだ1枚だけが手札へ")
}

console.log("=== F20 BSC18-043 公開した詩姫を召喚し、残りを破棄し、このマジックを場に置く／断ればトラッシュ ===")
{
    const cast = (seed: string, place: boolean | null): GameState => {
        const s = game(seed, place !== null)
        s.players.p1.deck = [WENDY, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
        s.players.p1.hand = [ANGEL]
        assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "いたずらエンジェルを使う")
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            const c = s.pendingChoice
            if (c.options?.includes("置く")) assert(act(s, "p1", place ? { type: "resolveChoice", option: "置く" } : { type: "resolveChoice" }) === null, place ? "置く" : "置かない")
            else if (c.options && c.options.length > 0) assert(act(s, "p1", { type: "resolveChoice", option: c.options[0]! }) === null, `選択：${c.options[0]}`)
            else if (c.candidates.length > 0) assert(act(s, "p1", { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "対象を選ぶ")
            else if (c.cardIndices && c.cardIndices.length > 0) assert(act(s, "p1", { type: "resolveChoice", cardIndex: c.cardIndices[0]! }) === null, "カードを選ぶ")
            else break
        }
        return s
    }
    const s = cast("angel-auto", null)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === WENDY), "詩姫を召喚した")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りは破棄")
    assert(onField(s, "p1", ANGEL) && !s.players.p1.trashCards.includes(ANGEL), "非対話はマジックをフィールドに置く")

    const s2 = cast("angel-yes", true)
    assert(onField(s2, "p1", ANGEL), "「置く」を選べばフィールドへ")
    const s3 = cast("angel-no", false)
    assert(!onField(s3, "p1", ANGEL) && s3.players.p1.trashCards.includes(ANGEL), "断ればトラッシュへ")
}

console.log("=== BSC18-044 詩姫を好きなだけ手元に置いた枚数だけ引き、このマジックを場に置く ===")
{
    const s = game("cute")
    s.players.p1.hand = [CUTE, WENDY, WENDY, VANILLA]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "キュート×キュートを使う")
    assert((s.players.p1.tegamoto ?? []).filter((id) => id === WENDY).length === 2, "詩姫2枚を手元へ")
    assert(s.players.p1.hand.length === 3 && s.players.p1.hand.includes(VANILLA), "2枚引いた（詩姫でないカードは残る）")
    assert(onField(s, "p1", CUTE), "マジックはフィールドへ")
}

console.log("=== F21 BSC18-009-3 BP合計10000まで好きなだけ指定し、そのバトルの間ブロックできない ===")
{
    const s = game("fonnina")
    const a = put(s, "p2", HADES, 1) // BP4000
    const b = put(s, "p2", BP7K, 1) // BP7000
    const c = put(s, "p2", VANILLA, 1) // BP1000
    const f = put(s, "p1", FONNINA, 2)
    toAttackStep(s)
    assert(act(s, "p1", { type: "attack", instanceId: f.instanceId }) === null, "フォンニーナでアタック")
    const cant = (i: CardInstance): boolean => timedHas(s, i, "cantBlock")
    assert(cant(b) && cant(c) && !cant(a), `合計10000以内（7000+1000）を指定し、BP4000 は残る（4000/7000/1000: ${cant(a)}/${cant(b)}/${cant(c)}）`)

    const s2 = game("fonnina-over")
    const big = put(s2, "p2", "BS01-031", 2) // BP7000
    const big2 = put(s2, "p2", BP7K, 2) // BP7000
    const f2 = put(s2, "p1", FONNINA, 2)
    toAttackStep(s2)
    assert(act(s2, "p1", { type: "attack", instanceId: f2.instanceId }) === null, "フォンニーナでアタック")
    const n = [big, big2].filter((i) => timedHas(s2, i, "cantBlock")).length
    assert(n === 1, `BP7000 を2体は合計14000 で入らない：1体だけ指定（実際: ${n}）`)
}

console.log("=== F21 対話：BP の合計を数えながら選び、予算を超える候補は外れる ===")
{
    const s = game("fonnina-ask", true)
    const a = put(s, "p2", HADES, 1) // BP4000
    const b = put(s, "p2", BP7K, 1) // BP7000
    const f = put(s, "p1", FONNINA, 2)
    toAttackStep(s)
    assert(act(s, "p1", { type: "attack", instanceId: f.instanceId }) === null, "フォンニーナでアタック")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(a.instanceId) && s.pendingChoice.candidates.includes(b.instanceId), "両方が候補")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: b.instanceId }) === null, "BP7000 を選ぶ")
    assert(s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(a.instanceId), "残り3000 なので BP4000 は候補から外れる")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "これで指定する")
    assert(timedHas(s, b, "cantBlock") && !timedHas(s, a, "cantBlock"), "選んだ1体だけブロックできない")
}

console.log("=== hostKinds BSC18-045 合体アルティメットのブレイヴも分離させ、BP-7000 で0になったら破壊 ===")
{
    const combinedUlt = (seed: string): { s: GameState; ult: CardInstance } => {
        const s = game(seed)
        const ult = createInstance(ULT, s.turn - 1, 1)
        s.players.p2.field.ultimates.push(ult)
        attachBrave(s, "p2", ult, createInstance(MERCURY, s.turn - 1, 0))
        refreshLevelAsOverrides(s)
        assert(ult.braveRefs !== undefined && ult.braveRefs.length === 1, "前提：アルティメットにブレイヴが合体している")
        return { s, ult }
    }
    const { s, ult } = combinedUlt("diva-ult")
    resolveAction(s, "p1", null, { type: "detachOpponentBrave", hostKinds: ["spirit", "ultimate"] })
    assert(ult.braveRefs === undefined && s.players.p2.field.combinedBraves.length === 0, "hostKinds に ultimate があればアルティメットからブレイヴが外れる")

    const { s: s2, ult: ult2 } = combinedUlt("diva-ult-default")
    resolveAction(s2, "p1", null, { type: "detachOpponentBrave" })
    assert(ult2.braveRefs !== undefined, "hostKinds を書かなければスピリットだけ（アルティメットは分離しない）")

    const { s: s4, ult: ult4 } = combinedUlt("diva-cast-ult")
    s4.players.p1.hand = [DIVA]
    assert(act(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ディーバシンフォニーを使う")
    assert(ult4.braveRefs === undefined, "カードの効果でも合体アルティメットのブレイヴが外れる")
    assert(!s4.players.p2.field.ultimates.includes(ult4), "外れて BP6000 になったアルティメットは BP-7000 で0になり破壊される")

    const s3 = game("diva-cast")
    const foe = put(s3, "p2", "BS01-031", 1) // BP4000
    s3.players.p1.hand = [DIVA]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ディーバシンフォニーを使う")
    assert(!s3.players.p2.field.spirits.includes(foe) && s3.players.p2.trashCards.includes("BS01-031"), "BP-7000 で0になった相手を破壊")
}

console.log("=== BSC18-027-e1 後半：場に【歌】のマジックがあれば相手のスピリットからブロックされない ===")
{
    const blocked = (seed: string, song: boolean): boolean => {
        const s = game(seed)
        const ivy = put(s, "p1", IVY, 1)
        if (song) placeMagic(s, "p1", HEALING)
        const self = ivy
        resolveAction(s, "p1", self, effectAction(IVY, "BSC18-027-e1"))
        return timedHas(s, self, "unblockable")
    }
    assert(blocked("ivy-song", true), "歌があればブロックされない")
    assert(!blocked("ivy-nosong", false), "歌が無ければ付かない")
}

console.log("=== F20 BSC18-042 バトル終了時にライフ2以下ならアタックステップを終え、その後このマジックを場に置く ===")
{
    const run = (seed: string, life: number, place: boolean): GameState => {
        const s = game(seed, true)
        s.players.p2.hand = [HEALING]
        s.players.p2.life = life
        const atk = put(s, "p1", HADES, 1)
        toAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
        if (s.priorityPlayer === "p1") assert(act(s, "p1", { type: "pass" }) === null, "アタック側パス")
        assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ヒーリングメロディを使う")
        assert(s.players.p2.trashCards.includes(HEALING) && !onField(s, "p2", HEALING), "使い終えた時点ではトラッシュ（まだ置かない）")
        while (s.isFlashTiming && s.battle && !s.pendingChoice) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュを閉じる")
        if (!s.pendingChoice) assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.pendingChoice?.options?.includes("置く") === true, "バトル終了時に置くかを聞く")
        assert(act(s, "p2", place ? { type: "resolveChoice", option: "置く" } : { type: "resolveChoice" }) === null, place ? "置く" : "置かない")
        return s
    }
    const s = run("healing-low", 3, true)
    assert(onField(s, "p2", HEALING) && !s.players.p2.trashCards.includes(HEALING), "トラッシュからフィールドへ")
    assert(s.phase !== "attack" || s.turnPlayer !== "p1", "ライフ 3→2 になったのでアタックステップは終わる")

    const s2 = run("healing-high", 5, false)
    assert(!onField(s2, "p2", HEALING) && s2.players.p2.trashCards.includes(HEALING), "断ればトラッシュのまま")
    assert(s2.phase === "attack" && s2.turnPlayer === "p1", "ライフ 5→4 ならアタックステップは続く")
}
