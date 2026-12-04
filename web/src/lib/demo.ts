/* ?demo 로 열면 로그인 없이 쓰는 미리보기용 예시 기록 (서버에는 저장되지 않음) */
const today = new Date();
const d = (n: number) => { const x = new Date(today); x.setDate(x.getDate() - n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const ME = "demo-user";
export const DEMO_ME = ME;
const U2 = "demo-u2";
export const DEMO_PEOPLE = [{ id: U2, display_name: "김은혜", color: "#e0875b" }, { id: "demo-u3", display_name: "박소망", color: "#7a8fe0" }];
export const demoSeed: Record<string, any[]> = {
  entries: [
    { id: "e1", uid: ME, kind: "qt", book: "judg", title: "형제끼리 싸우게 된 말 한마디", date: d(0), ref: "사사기 12:1~15", summary: "암몬을 이긴 입다에게 에브라임이 따지고, 거친 말이 내전으로 번진다.",
      blocks: [
        { id: "b1", type: "word", text: "1 에브라임 사람들이 모여 북으로 가서 입다에게 이르되\n2 입다가 그들에게 이르되 나와 내 백성이 암몬 자손과 크게 싸울 때에\n3 여호와께서 그들을 내 손에 넘겨 주셨거늘" },
        { id: "b2", type: "obs", text: "- 에브라임은 싸움이 **끝난 뒤에** 왔다\n- 같은 불평이 기드온 때(8:1)에도 있었다" },
        { id: "b3", type: "expl", text: "에브라임의 교만과 입다의 상처가 부딪쳤다. ==유순한 대답은 분노를 쉬게 한다== (잠 15:1)" },
        { id: "b4", type: "med", text: "오늘 들은 서운한 말에 {+기드온처럼+} 낮추어 대답하기" }], createdAt: d(0) + "T08:00:00Z" },
    { id: "e2", uid: ME, kind: "qt", book: "judg", title: "급한 서원", date: d(2), ref: "사사기 11:29~40", summary: "", blocks: [{ id: "c1", type: "word", text: "29 이에 여호와의 신이 입다에게 임하시니" }, { id: "c2", type: "med", text: "하나님과 거래하려 하지 않기" }], createdAt: d(2) + "T08:00:00Z" },
    { id: "e3", uid: ME, kind: "sermon", book: "eph", title: "깨어 일어나라", date: d(5), ref: "에베소서 5:14~18", preacher: "담임목사", service: "주일 2부 예배", summary: "", blocks: [{ id: "s1", type: "serm", text: "- 영혼의 호흡: 죄고백과 성령충만" }], createdAt: d(5) + "T11:00:00Z" },
    { id: "x1", uid: U2, kind: "qt", book: "judg", title: "기드온의 대답", date: d(1), ref: "사사기 8:1~3", summary: "에브라임을 높여 준 기드온의 겸손", blocks: [{ id: "x1a", type: "word", text: "2 기드온이 그들에게 이르되 이제 나의 한 일이 너희가 한 것에 비교되겠느냐" }, { id: "x1b", type: "med", text: "공을 돌리는 말 한마디 연습하기" }], createdAt: d(1) + "T07:00:00Z", sharedAt: d(1) + "T07:00:00Z" },
    { id: "e4", uid: ME, kind: "qt", book: "josh", title: "약속을 지키신 하나님", date: d(9), ref: "여호수아 23:1~11", summary: "", blocks: [], createdAt: d(9) + "T08:00:00Z" },
  ],
  prayers: [
    { id: "p1", uid: ME, title: "태국 선교의 문이 열리도록", category: "ccc", date: d(20), answered: false, blocks: [{ id: "q1", type: "sit", text: "방학 단기선교 준비 중" }, { id: "q2", type: "req", text: "- 팀원들의 마음이 하나 되도록\n- 비자와 일정" }], createdAt: d(20) + "T09:00:00Z" },
    { id: "p2", uid: ME, title: "가족 건강", category: "home", date: d(40), answered: true, answeredAt: d(3), blocks: [{ id: "q3", type: "ans", text: "검사 결과가 좋게 나왔다" }], createdAt: d(40) + "T09:00:00Z" },
  ],
  groups: [{ id: "g1", name: "주안 CCC 순모임", desc: "함께 말씀을 나누는 순", createdBy: ME, createdAt: d(30), joinMode: "code", code: "K7QM2P" }],
  memberships: [{ id: "g1__" + ME, gid: "g1", uid: ME, joinedAt: d(30) }, { id: "g1__" + U2, gid: "g1", uid: U2, joinedAt: d(29) }],
  profiles: [{ id: ME, role: "순장", bio: "태국 선교를 꿈꾸는 대학생" }, { id: U2, role: "순원", bio: "요즘 사사기를 묵상하고 있어요" }],
  joinreqs: [{ id: "g1__demo-u3", gid: "g1", uid: "demo-u3", at: d(0) + "T05:00:00Z" }],
  prshares: [{ id: "g1__pq", gid: "g1", uid: U2, prayerId: "pq", title: "기말고사 준비", category: "me", blocks: [{ type: "req", text: "- 시험 기간에도 QT를 놓치지 않도록" }], sharedAt: d(0) + "T06:00:00Z" }],
  reactions: [{ id: "g1__q_x1__" + ME, gid: "g1", item: "q_x1", uid: ME, emoji: "🙏", at: d(1) + "T09:00:00Z" }],
  comments: [{ id: "cm1", gid: "g1", item: "q_x1", uid: U2, text: "저도 이 말씀 붙잡고 있어요!", at: d(1) + "T10:00:00Z" }],
  user_meta: [{ id: "motto", qt: "주의 말씀은 내 발에 등이요 내 길에 빛이니이다", text: "", share: "" }],
};
