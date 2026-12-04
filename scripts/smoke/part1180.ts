// smoke パート1180（BS25 紫 U07：011-2 マジックの「アタックステップを終了する」効果の発揮に反応／012-1 トラッシュのこのカードのエンドステップ召喚／017-1 ドローステップのドロー前の破棄で+1枚／017-2 破壊時効果の破壊させない発揮（自身を除く）。docs/design/BS25_PLAN_purple.md）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    fireStepTriggers,
    fireSummonTrigger,
    getCard,
    resolveMagic,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VASSAGO = "BS25-011" // 生還者ヴァサーゴ（紫・コスト3）
const NAGA = "BS25-012" // ルーンマスターナーガ（紫・コスト3）
const AINI = "BS25-017" // 冥猫蛇アイニ（紫・コスト9）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SILENT_WALL = "BS01-144" // サイレントウォール（フラッシュ：バトル終了時にアタックステップを終了する）
const WILD_POWER = "BS01-133" // ワイルドパワー（フラッシュ：BP+2000。「アタックステップを終了する」を持たない）
const ZABULGAN = "BS07-017" // 冥獣士ザブルガン（Lv2-3『破壊時』相手のスピリット上のコア2個をボイドに）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット・赤・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VASSAGO).name === "生還者ヴァサーゴ" && getCard(VASSAGO).cost === 3, "VASSAGOは生還者ヴァサーゴ")
    assert(getCard(NAGA).name === "ルーンマスターナーガ" && getCard(NAGA).cost === 3, "NAGAはルーンマスターナーガ")
    assert(getCard(AINI).name === "冥猫蛇アイニ" && getCard(AINI).cost === 9, "AINIは冥猫蛇アイニ")
    assert(getCard(SILENT_WALL).name === "サイレントウォール" && getCard(SILENT_WALL).type === "magic", "SILENT_WALLはサイレントウォール")
    assert(getCard(WILD_POWER).name === "ワイルドパワー" && getCard(WILD_POWER).type === "magic", "WILD_POWERはワイルドパワー")
    assert(getCard(ZABULGAN).name === "冥獣士ザブルガン", "ZABULGANは冥獣士ザブルガン")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

console.log("=== 1. 011-2 動く: アルティメットがいて、相手が「アタックステップを終了する」マジックを使ったら相手は手札2枚を破棄 ===")
{
    const s = game("vassago-hit")
    put(s, "p1", VASSAGO, 2) // Lv2
    s.players.p1.field.ultimates.push(createInstance(ULT, s.turn, 3))
    const trashBefore = s.players.p2.trashCards.length
    resolveMagic(s, "p2", SILENT_WALL, "flash")
    assert(s.players.p2.hand.length === 1, "相手の手札3枚のうち2枚が破棄された")
    assert(s.players.p2.trashCards.length === trashBefore + 2, "破棄された2枚が相手のトラッシュへ")
}

console.log("=== 2. 011-2 動かない: アルティメットがいなければ破棄しない ===")
{
    const s = game("vassago-no-ult")
    put(s, "p1", VASSAGO, 2) // Lv2 だがアルティメットがいない
    resolveMagic(s, "p2", SILENT_WALL, "flash")
    assert(s.players.p2.hand.length === 3, "手札は破棄されない")
}

console.log("=== 3. 011-2 動かない: 「アタックステップを終了する」を持たないマジックでは破棄しない ===")
{
    const s = game("vassago-other-magic")
    put(s, "p1", VASSAGO, 2)
    s.players.p1.field.ultimates.push(createInstance(ULT, s.turn, 3))
    const target = put(s, "p2", VANILLA, 1)
    resolveMagic(s, "p2", WILD_POWER, "flash", target.instanceId)
    assert(s.players.p2.hand.length === 3, "手札は破棄されない")
}

console.log("=== 4. 012-1 動く: 自分のエンドステップにトラッシュのナーガをコストを払って召喚 ===")
{
    const s = game("naga-endstep")
    s.players.p1.trashCards.push(NAGA)
    s.phase = "attack"
    endTurn(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NAGA), "トラッシュのナーガが召喚された")
    assert(!s.players.p1.trashCards.includes(NAGA), "トラッシュからは消えた")
}

console.log("=== 5. 012-1 動かない: コストが払えなければ召喚されない ===")
{
    const s = game("naga-no-core")
    s.players.p1.trashCards.push(NAGA)
    s.players.p1.reserve = 0
    s.phase = "attack"
    endTurn(s)
    assert(s.players.p1.trashCards.includes(NAGA), "ナーガはトラッシュに残る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === NAGA), "召喚されていない")
}

console.log("=== 6. 017-1 動く: ドローステップのドローの前に手札のアイニを破棄してドローが1枚増える ===")
{
    const s = game("aini-drawstep")
    s.players.p1.hand = [AINI, VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    fireStepTriggers(s, "draw", undefined, "enter", "before")
    assert(s.players.p1.trashCards.filter((id) => id === AINI).length === 1, "手札のアイニが破棄された")
    assert(s.players.p1.deck.length === deckBefore - 1, "破棄したぶん1枚引いた")
    assert(s.players.p1.hand.length === 3, "手札は破棄1枚・ドロー1枚で変わらない")
}

console.log("=== 7. 017-1 動かない: 相手のドローステップではない（相手の手札のアイニは破棄されない） ===")
{
    const s = game("aini-opp-drawstep")
    s.players.p2.hand = [AINI, VANILLA, VANILLA]
    const deckBefore = s.players.p2.deck.length
    fireStepTriggers(s, "draw", undefined, "enter", "before")
    assert(s.players.p2.hand.length === 3 && s.players.p2.hand.includes(AINI), "相手の手札のアイニは破棄されない")
    assert(s.players.p2.deck.length === deckBefore, "相手は余分に引いていない")
}

console.log("=== 8. 017-2 動く: 召喚時に他のスピリットの『破壊時』を破壊させずに発揮し、アイニ自身の『破壊時』は発揮しない ===")
{
    const s = game("aini-fireeffect")
    put(s, "p1", ZABULGAN, 3) // Lv2：『破壊時』相手のスピリット上のコア2個をボイドに
    const aini = put(s, "p1", AINI, 3) // Lv2：自身の『破壊時』（017-3）も有効
    const foe = put(s, "p2", VANILLA, 3)
    fireSummonTrigger(s, "p1", aini)
    assert(foe.cores === 1, "ザブルガンの『破壊時』だけ発揮（コア2個がボイドへ）。アイニ自身の『破壊時』（さらに1個）は発揮していない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === aini.instanceId), "スピリットは破壊されていない")
}

console.log("=== 9. 017-2 動かない: 『破壊時』を持たないLvのスピリットしかいなければ何も起きない ===")
{
    const s = game("aini-fireeffect-none")
    put(s, "p1", ZABULGAN, 1) // Lv1：『破壊時』はLv2以上
    const aini = put(s, "p1", AINI, 1)
    const foe = put(s, "p2", VANILLA, 3)
    fireSummonTrigger(s, "p1", aini)
    assert(foe.cores === 3, "コアは動かない")
}

console.log("すべてのチェックに合格しました 🎉（part1180）")
