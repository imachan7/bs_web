// 創界神ネクサスのアクション：【神技】の支払いと、《神託》の誘発の種類
import type { Oracle } from "../type"

// 「このネクサスのコアN個をボイドに置く」。count は印刷された N で、実際に払う数は grandwalkerSkillCost（shared/rules/grandwalker.ts）で求める
export type GrandwalkerAction = { type: "grandwalkerCores"; count: number }

// 《神託》の誘発の種類。「配置での神託」は、条件に合うほかのネクサスを配置したときのこと。《神託》を持つネクサス自身の配置は含まない（Q622）
export type OracleArrivalKind = NonNullable<Oracle["limit"]>["on"][number]
