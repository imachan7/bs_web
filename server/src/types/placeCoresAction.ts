// placeCores（コアを置く）の型。effectAction.ts の肥大化を抑えるため切り出し
import type { EffectCounter, PlayerId, TargetFilter } from "../type"
import type { EffectAction, Runtime } from "./effectAction"

// placeCores の取り元と行き先・個数の組み合わせ（#1268）。void／destroyed／paidSpirit は
// 複数取り元用の placeCoresGather が取り元に持たないので、to:"self"・count:"any"・取り元の配列と
// 組み合わせると無言で何も置かれない（甲蛾忍ルニヘル #1424）。その組み合わせは型で書けなくする。
// 自身へ置くときは to:"spirit", target:"self" で書く。
export type PlaceCoresTo = "reserve" | "trash" | "life" | "spirit" | "nexus" | "deckSide" | "deckSideToReserve" | "self"
export type PlaceCoresGatherFrom = "reserve" | "trash" | "self" | "field" | "ownSpirits" | "life"

export type PlaceCoresCommon = { type: "placeCores"; soulChoiceTarget?: Runtime<string>; ifSoulCorePlaced?: EffectAction; andThen?: Runtime<EffectAction>; eventTargetId?: Runtime<string>; target?: "self" | "one" | "all"; anyField?: true; anySide?: true; targets?: number; targetsCounter?: Runtime<EffectCounter>; filter?: TargetFilter; fromInstanceId?: Runtime<string>; countCounter?: EffectCounter; countMax?: number; upTo?: true; fillTo?: number; downTo?: number; upToLevel?: number; orReserve?: true; excludeIds?: Runtime<string[]>; upToTargetId?: Runtime<string>; spread?: true; spreadRemaining?: Runtime<number>; spreadChosen?: Runtime<string[]>; gathered?: Runtime<number>; gatherNeed?: Runtime<number>; lifeTaken?: Runtime<true>; lifeTakenCount?: Runtime<number>; gatherPick?: Runtime<string>; gatherLifeCount?: Runtime<number>; noOwnBurst?: true; replacedFromVoid?: Runtime<true>; redirectLifePid?: Runtime<PlayerId>; seimeiChecked?: Runtime<true>; excludeUltimate?: true; maxLife?: number }
// placeCoresGather が受ける枝。単一取り元の枝と混ぜると spread が union になって exactOptionalPropertyTypes で落ちる
// excludeSoulCore＝トラッシュ/リザーブ等から置くときに[ソウルコア]を除く（F26。BS40-009。void/destroyed には書けないようこの枝だけに置く）
export type PlaceCoresGatherAction = PlaceCoresCommon & { from: PlaceCoresGatherFrom | PlaceCoresGatherFrom[]; to: PlaceCoresTo; count: number | "all" | "any"; excludeSoulCore?: true }
