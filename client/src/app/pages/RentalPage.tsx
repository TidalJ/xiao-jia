import { Section } from "../../HomeUI";
import {
  RENTAL_ROOMS, TENANT_QUESTIONS, applicantsFor, rentDateText, tenantById,
  type RentalState, type TenantCandidate,
} from "../../rental";

export interface RentalPageProps {
  rental: RentalState;
  tenantAsked: Record<string, number[]>;
  onGoUpstairs: () => void;
  onOpenWallet: () => void;
  onListRoom: (idx: number) => void;
  onUnlistRoom: (idx: number) => void;
  onStartInterview: (idx: number, c: TenantCandidate) => void;
  onAskTenant: (c: TenantCandidate, qi: number) => void;
  onSignLease: (idx: number, c: TenantCandidate) => void;
  onEndInterview: () => void;
  onCollectRent: (idx: number) => void;
  onTenantTalk: (t: TenantCandidate) => void;
  onEndLease: (idx: number) => void;
  onTenantInteract: (idx: number, kind: "chat" | "visit" | "meal" | "rent") => void;
}

function ApplicantCard({
  idx, roomName, rent, c, isInterviewing, asked,
  onStartInterview, onAskTenant, onSignLease, onEndInterview,
}: {
  idx: number; roomName: string; rent: number;
  c: TenantCandidate; isInterviewing: boolean; asked: number[];
  onStartInterview: (idx: number, c: TenantCandidate) => void;
  onAskTenant: (c: TenantCandidate, qi: number) => void;
  onSignLease: (idx: number, c: TenantCandidate) => void;
  onEndInterview: () => void;
}) {
  return (
    <div className="rounded-xl bg-white px-3 py-2">
      <span className="block text-sm font-semibold">
        {c.name} · {c.age} 歲 · {c.job} · 週收入 ${c.income}
      </span>
      <span className="block text-[13px] text-dim">{c.personality}。{c.habits}</span>
      {!isInterviewing ? (
        <button
          type="button"
          aria-label={`請${c.name}來家裡面試二樓${roomName}`}
          onClick={() => onStartInterview(idx, c)}
          className="mt-1.5 min-h-11 w-full rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
        >
          請他來面試
        </button>
      ) : (
        <>
          <p className="mt-1.5 text-[13px] font-semibold text-sage-deep">
            {c.name}在客廳面試中，小團小鼠提問：
          </p>
          <div className="mt-1 grid gap-1.5">
            {TENANT_QUESTIONS.map((q, qi) => (
              <button
                key={q}
                type="button"
                aria-label={`問${c.name}：${q}`}
                onClick={() => onAskTenant(c, qi)}
                className={`min-h-11 rounded-full px-3 text-left text-sm ${asked.includes(qi) ? "bg-sage-soft text-sage-deep" : "bg-tile"}`}
              >
                {asked.includes(qi) ? "✓ " : ""}{q}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              aria-label={`和${c.name}簽租約，二樓${roomName}租金每兩星期 ${rent} 元`}
              onClick={() => onSignLease(idx, c)}
              className="min-h-11 flex-1 rounded-full bg-[#a03a4a] px-2 text-sm font-bold text-white"
            >
              簽租約 · {c.name}搬入
            </button>
            <button
              type="button"
              aria-label={`結束${c.name}的面試，再看看其他申請人`}
              onClick={onEndInterview}
              className="min-h-11 flex-1 rounded-full bg-tile px-2 text-sm font-semibold"
            >
              再看看其他人
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function OccupiedRoomBlock({
  idx, roomName, rent, state, tenant, onCollectRent, onTenantTalk, onEndLease, onTenantInteract,
}: {
  idx: number; roomName: string; rent: number;
  state: RentalState["rooms"][number]; tenant: TenantCandidate;
  onCollectRent: (idx: number) => void; onTenantTalk: (t: TenantCandidate) => void; onEndLease: (idx: number) => void;
  onTenantInteract: (idx: number, kind: "chat" | "visit" | "meal" | "rent") => void;
}) {
  const rentDue = Date.now() >= state.nextRentAt;
  return (
    <>
      <p className="mt-1 text-[13px]">
        租客{tenant.name}（{tenant.job}）住在二樓{roomName}，{rentDateText(state.signedAt)}簽約。
        {rentDue
          ? "租金到期啦，可以收租。"
          : `下次收租 ${rentDateText(state.nextRentAt)}，每兩星期一次，自動進錢包。`}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-label={`收二樓${roomName}租金 ${rent} 元`}
          onClick={() => onCollectRent(idx)}
          className={`min-h-11 flex-1 rounded-full px-2 text-sm font-bold ${rentDue ? "bg-sage text-white" : "bg-white"}`}
        >
          {rentDue ? `收租 $${rent}` : `下次收租 ${rentDateText(state.nextRentAt)}`}
        </button>
        <button type="button" aria-label={`和租客${tenant.name}聊天，走外樓梯上二樓`}
          onClick={() => onTenantInteract(idx, "chat")}
          className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-bold text-white">聊天</button>
        <button type="button" aria-label={`去二樓${roomName}串門找租客${tenant.name}`}
          onClick={() => onTenantInteract(idx, "visit")}
          className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">串門</button>
        <button type="button" aria-label={`租客${tenant.name}做飯邀請上二樓一起吃飯`}
          onClick={() => onTenantInteract(idx, "meal")}
          className="min-h-11 flex-1 rounded-full bg-[#e8a541] px-2 text-sm font-bold text-white">一起吃飯</button>
        <button type="button" aria-label={`提醒租客${tenant.name}收租`}
          onClick={() => onTenantInteract(idx, "rent")}
          className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold">收租提醒</button>
        <button
          type="button"
          aria-label={`聽租客${tenant.name}說說二樓生活`}
          onClick={() => onTenantTalk(tenant)}
          className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
        >
          聽{tenant.name}說說
        </button>
        <button
          type="button"
          aria-label={`租客${tenant.name}退租，退還押金，${roomName}空出再出租`}
          onClick={() => onEndLease(idx)}
          className="min-h-11 flex-1 rounded-full bg-coral-soft px-2 text-sm font-semibold text-coral"
        >
          退租換人
        </button>
      </div>
    </>
  );
}

function RoomRentalCard({ idx, props }: { idx: number; props: RentalPageProps }) {
  const room = RENTAL_ROOMS[idx]!;
  const state = props.rental.rooms[idx]!;
  const tenant = tenantById(state.tenantId);
  const applicants = applicantsFor(props.rental, idx);
  const interviewing = props.rental.interviewRoom === idx ? tenantById(props.rental.interviewId) : null;
  const statusTag = state.status === "occupied" && tenant
    ? ` · 已租給${tenant.name}`
    : state.status === "listed" ? " · 出租中，接受申請" : " · 空房";
  return (
    <div className="rounded-2xl bg-tile px-3 py-2.5">
      <span className="block text-sm font-semibold">二樓{room.name} · ${room.rent}/兩星期{statusTag}</span>
      <span className="block text-[13px] text-dim">{room.detail}。押金 ${room.rent}，共用客廳、廚房、衛浴和洗衣區。</span>
      {state.status === "empty" && (
        <button
          type="button"
          aria-label={`發布出租二樓${room.name}，租金每兩星期 ${room.rent} 元`}
          onClick={() => props.onListRoom(idx)}
          className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white"
        >
          發布出租
        </button>
      )}
      {state.status === "listed" && (
        <>
          <p className="mt-1.5 text-[13px] font-semibold text-sage-deep">申請人（{applicants.length} 位），請來家裡面試再選：</p>
          <div className="mt-1 grid gap-1.5">
            {applicants.map((c) => (
              <ApplicantCard
                key={c.id} idx={idx} roomName={room.name} rent={room.rent} c={c}
                isInterviewing={interviewing?.id === c.id} asked={props.tenantAsked[c.id] ?? []}
                onStartInterview={props.onStartInterview} onAskTenant={props.onAskTenant}
                onSignLease={props.onSignLease} onEndInterview={props.onEndInterview}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label={`取消出租二樓${room.name}`}
            onClick={() => props.onUnlistRoom(idx)}
            className="mt-1.5 min-h-11 w-full rounded-full bg-white px-2 text-sm font-semibold"
          >
            先不租了
          </button>
        </>
      )}
      {state.status === "occupied" && tenant && (
        <OccupiedRoomBlock
          idx={idx} roomName={room.name} rent={room.rent} state={state} tenant={tenant}
          onCollectRent={props.onCollectRent} onTenantTalk={props.onTenantTalk} onEndLease={props.onEndLease} onTenantInteract={props.onTenantInteract}
        />
      )}
    </div>
  );
}

export function RentalPage(props: RentalPageProps) {
  const occupied = props.rental.rooms.filter((r) => r.status === "occupied").length;
  const fortnightIncome = props.rental.rooms.reduce(
    (sum, r, i) => sum + (r.status === "occupied" ? RENTAL_ROOMS[i]!.rent : 0),
    0,
  );
  return (
    <Section title="二樓出租層 · 外樓梯獨立出入口">
      <p className="mb-2 text-sm text-dim">
        二樓有 5 房、2 衛浴、1 客廳、1 廚房和洗衣區，家具齊全。租客從外置樓梯獨立出入口上下樓，不經過一樓主人家。
        發布出租後申請人來申請，請來家裡面試，小團小鼠提問選人，簽約後租客搬入二樓生活，租金每兩星期收一次進錢包。
        {occupied > 0 ? ` 現在 ${occupied} 間已租出，每兩星期租金收入 $${fortnightIncome}。` : ""}
      </p>
      <div className="mb-2 flex flex-wrap gap-2">
        <button
          type="button"
          aria-label="上外樓梯去二樓出租層看看"
          onClick={props.onGoUpstairs}
          className="min-h-11 rounded-full bg-sage px-4 text-sm font-bold text-white"
        >
          上二樓看看
        </button>
        <button
          type="button"
          aria-label="打開錢包看租金賬本"
          onClick={props.onOpenWallet}
          className="min-h-11 rounded-full bg-tile px-4 text-sm font-semibold"
        >
          錢包賬本
        </button>
      </div>
      <div className="grid gap-2">
        {RENTAL_ROOMS.map((room, idx) => (
          <RoomRentalCard key={room.id} idx={idx} props={props} />
        ))}
      </div>
    </Section>
  );
}
