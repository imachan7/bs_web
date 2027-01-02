// placeCores（コアを置く）の型。effectAction.ts の肥大化を抑えるため切り出し
import type { Color, EffectCounter, GrandwalkerPick, PlayerId, TargetFilter } from "../type"
import type { EffectAction, Runtime } from "./effectAction"

// placeCores の取り元と行き先・個数の組み合わせ（#1268）。void／destroyed／paidSpirit は
// 複数取り元用の placeCoresGather が取り元に持たないので、to:"self"・count:"any"・取り元の配列と
// 組み合わせると無言で何も置かれない（甲蛾忍ルニヘル #1424）。その組み合わせは型で書けなくする。
// 自身へ置くときは to:"spirit", target:"self" で書く。
export type PlaceCoresTo = "reserve" | "trash" | "life" | "spirit" | "nexus" | "deckSide" | "deckSideToReserve" | "self" | "selfOrOwnNexus" | "creationStone" | "selfOrCreationStone"
export type PlaceCoresGatherFrom = "reserve" | "trash" | "self" | "field" | "ownField" | "ownSpirits" | "life"

export type PlaceCoresSlot =
    | { to: "self"; filter?: never }
    | { to: "spirit"; filter: TargetFilter }
    | { to: "nexus"; filter: TargetFilter }

export type PlaceCoresCommon = { type: "placeCores"; creationStoneFilter?: never; soulChoiceTarget?: Runtime<string>; ifSoulCorePlaced?: EffectAction; ifBecameLevel?: { level: number; action: EffectAction }; andThen?: Runtime<EffectAction>; eventTargetId?: Runtime<string>; target?: "self" | "one" | "all"; anyField?: true; anySide?: true; targets?: number; targetsCounter?: Runtime<EffectCounter>; filter?: TargetFilter; fromInstanceId?: Runtime<string>; countCounter?: EffectCounter; countMax?: number; upTo?: true; fillTo?: number; downTo?: number; upToLevel?: number; orReserve?: true; orTrash?: never; orTrashRemaining?: never; orTrashAsked?: never; orGrandwalker?: never; excludeIds?: Runtime<string[]>; upToTargetId?: Runtime<string>; spread?: true; spreadRemaining?: Runtime<number>; spreadChosen?: Runtime<string[]>; spreadBecameLevelTargetId?: Runtime<string>; gathered?: Runtime<number>; gatherNeed?: Runtime<number>; lifeTaken?: Runtime<true>; lifeTakenCount?: Runtime<number>; gatherPick?: Runtime<string>; gatherLifeCount?: Runtime<number>; destInstanceId?: Runtime<string>; destDone?: Runtime<string[]>; soulMovedCount?: Runtime<number>; noOwnBurst?: true; replacedFromVoid?: Runtime<true>; voidCoreDrawDeclined?: Runtime<true>; lifeGainReplaceDeclinedIds?: Runtime<string[]>; redirectLifePid?: Runtime<PlayerId>; seimeiChecked?: Runtime<true>; excludeUltimate?: true; maxLife?: number; slots?: PlaceCoresSlot[]; slotsChosen?: Runtime<(string | null)[]>; slotsPicking?: Runtime<true>; accumulatePlaced?: Runtime<number> }
// orTrash＝「自分のスピリット/トラッシュに置く」（G51-5・BS51-027。1個ずつ置き先を選ぶ。
// 自分のスピリットがいなければトラッシュへ）。orReserve（全個数を1回で選ぶ）と両方書く形は
// 置き先が定まらないので、共通部から orReserve を外した専用の枝にして型で書けなくする。
// 書ける形はボイドから自分のスピリットへ個数指定で置くものだけ（validate-cards でも同じ形に絞る）
export type PlaceCoresOrTrashAction = Omit<PlaceCoresCommon, "orReserve" | "orTrash" | "orTrashRemaining" | "orTrashAsked" | "orGrandwalker" | "replacedFromVoid"> & {
    to: "spirit"
    count: number
    orReserve?: never
    orTrash: true
    orTrashRemaining?: Runtime<number>
    orTrashAsked?: Runtime<true>
    orGrandwalker?: never
    excludeSoulCore?: never
} & (
    // カードデータに書けるのは from:"void" だけ。from:"life" は voidCoreFromLife で
    // ボイド取り元がライフへ置換された内部形（replacedFromVoid つき）だけを受ける
    | { from: "void"; replacedFromVoid?: never }
    | { from: "life"; replacedFromVoid: Runtime<true> }
)
// orGrandwalker＝「自分の条件に合う創界神ネクサスか、自分のスピリットに置く」（G50-11・BS50-044）。
// 創界神ネクサスとスピリットを1回の対象選択でまとめて選べる。創界神側へ置くときは addGrandwalkerCores を通す
export type PlaceCoresOrGrandwalkerAction = Omit<PlaceCoresCommon, "orReserve" | "orTrash" | "orTrashRemaining" | "orTrashAsked" | "orGrandwalker" | "replacedFromVoid"> & {
    to: "spirit"
    count: number
    orReserve?: never
    orTrash?: never
    orTrashRemaining?: never
    orTrashAsked?: never
    orGrandwalker: GrandwalkerPick
    excludeSoulCore?: never
} & (
    | { from: "void"; replacedFromVoid?: never }
    | { from: "life"; replacedFromVoid: Runtime<true> }
)
// slots＝「◯◯1体と△△1体にコア1個ずつを置く」枠ごとの絞り込み（BS51-055-2）。to:"spirit"・count は1枠あたりの個数。
// 枠ごとに別々の個体を選び（同じ個体を2枠に選べない）、全枠の対象を決めてから同時に置く。
// 候補の無い枠は置かずに次へ進む。置いた総数は lastPlacedCores に記録する（「この効果でコアを2個置いたとき」）。
// slotsChosen／slotsPicking は選択待ちをまたぐ内部用。accumulatePlaced は複数体へ分けて置くときの置いた総数の持ち回り（内部用）
// placeCoresGather が受ける枝。単一取り元の枝と混ぜると spread が union になって exactOptionalPropertyTypes で落ちる
// excludeSoulCore＝トラッシュ/リザーブ等から置くときに[ソウルコア]を除く（F26。BS40-009。void/destroyed には書けないようこの枝だけに置く）
// F54A-2（BS54-027・050・060 等）：ボイドから自分の創界石ネクサス（または自身/創界石ネクサス）へコアを置く枝。
// 創界石側へ置くときはボイド増加阻害を受けず（Q1384）、ボイド増加誘発も起こさず（Q1385）、[ソウルコア]は置けない（Q1396）。
// 置く先の数が書かれていない効果は複数体へ分けて置ける（CONFIRMED_RULES）
export type CreationStoneFilter =
    | { color: Color | "any"; onlyColor?: never }
    | { onlyColor: Color; color?: never }

type PlaceCoresToCreationStoneBase = {
    type: "placeCores"
    from: "void"
    creationStoneFilter: CreationStoneFilter
    count: number
    // 他枝専用オプションは型で書けなくする（pay.ts / payResolve.ts からの共通参照も安全に通す）
    filter?: never
    ifSoulCorePlaced?: never
    anyField?: never
    anySide?: never
    countCounter?: never
    countMax?: never
    orReserve?: never
    orTrash?: never
    orGrandwalker?: never
    spread?: never
    slots?: never
    excludeSoulCore?: never
}

export type PlaceCoresToCreationStoneAction = PlaceCoresToCreationStoneBase & (
    | {
          to: "creationStone" | "selfOrCreationStone"
          share?: never
          targets?: never
          optional?: never
          upTo?: true
          creationStonePlan?: Runtime<Record<string, number>>
          creationStoneRemaining?: Runtime<number>
          creationStonePickedIds?: never
      }
    | {
          // BS55-X04：「ボイドからコア count 個ずつを自分の条件一致創界石ネクサス最大 targets つに置く」。
          // 同じ創界石は2回選べない。optional: true なら置かない・少なく置くも可。コアは同時に置く
          to: "creationStone"
          share: "each"
          targets: number
          optional: boolean
          upTo?: never
          creationStonePlan?: never
          creationStoneRemaining?: never
          creationStonePickedIds?: Runtime<string[]>
      }
)

export type PlaceCoresGatherAction = PlaceCoresCommon & { from: PlaceCoresGatherFrom | PlaceCoresGatherFrom[]; to: Exclude<PlaceCoresTo, "creationStone" | "selfOrCreationStone">; count: number | "all" | "any"; excludeSoulCore?: true }
