"use client";

import { useActionState } from "react";
import {
  updateTravelSupportTaskStatusAction,
  changeTravelSupportStatusAction,
} from "@/server/actions/travel-support";
import type { TravelSupportActionState } from "@/lib/validations/travel-support";

type Option = { id: string; label: string };
const initialState: TravelSupportActionState = {};
const selectClass =
  "h-11 min-w-[9.5rem] flex-1 rounded-md border border-[var(--line)] bg-white py-2 pl-2 pr-7 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";
const controlRowClass = "flex min-w-0 flex-row items-center gap-2";
const buttonClass =
  "inline-flex h-11 w-16 shrink-0 items-center justify-center rounded-md px-1 text-center text-xs font-medium leading-tight tracking-normal whitespace-normal outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60 lg:w-24 lg:px-2";

function Message({ state }: { state: TravelSupportActionState }) {
  return state.message ? (
    <p
      className={`mt-3 break-words text-sm ${
        state.messageType === "success" ? "text-[#245b50]" : "text-red-700"
      }`}
      role={state.messageType === "success" ? "status" : "alert"}
    >
      {state.message}
    </p>
  ) : null;
}

function ProcessStatusForm({
  fieldName,
  label,
  options,
  status,
  travelSupportId,
}: {
  fieldName: "transferStatus" | "accommodationStatus";
  label: string;
  options: Option[];
  status: string;
  travelSupportId: string;
}) {
  const [state, action, pending] = useActionState(
    updateTravelSupportTaskStatusAction,
    initialState,
  );
  const id = `${fieldName}-quick-update`;

  return (
    <form action={action} className="flex min-w-0 flex-col gap-2">
      <input name="travelSupportId" type="hidden" value={travelSupportId} />
      <input name="task" type="hidden" value={fieldName} />
      <label className="text-left text-sm font-medium text-[var(--ink)]" htmlFor={id}>
        {label}
      </label>
      <div className={controlRowClass}>
        <select className={selectClass} defaultValue={status} id={id} name="status">
          {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        <button
          className={`${buttonClass} border border-[var(--line)] bg-white text-[var(--ink)] hover:bg-[var(--canvas)]`}
          disabled={pending}
          type="submit"
        >
          {pending ? "Kaydediliyor..." : "Durumu Kaydet"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function TravelSupportWorkflowForms({
  travelSupportId,
  status,
  transferStatus,
  accommodationStatus,
  overallOptions,
  taskOptions,
}: {
  travelSupportId: string;
  status: string;
  transferStatus: string;
  accommodationStatus: string;
  overallOptions: Option[];
  taskOptions: Option[];
}) {
  const [state, action, pending] = useActionState(
    changeTravelSupportStatusAction,
    initialState,
  );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
      <form action={action} className="flex min-w-0 flex-col gap-2">
        <input name="travelSupportId" type="hidden" value={travelSupportId} />
        <label className="text-left text-sm font-medium text-[var(--ink)]" htmlFor="travel-support-status">
          Genel Organizasyon Durumu
        </label>
        <div className={controlRowClass}>
          <select
            className={selectClass}
            defaultValue={status}
            id="travel-support-status"
            name="status"
          >
            {overallOptions.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
          <button
            className={`${buttonClass} bg-[var(--accent-strong)] text-white hover:bg-[#19483f]`}
            disabled={pending}
            type="submit"
          >
            {pending ? "Kaydediliyor..." : "Durumu Güncelle"}
          </button>
        </div>
        <Message state={state} />
      </form>
      <ProcessStatusForm
        fieldName="transferStatus"
        label="Transfer Durumu"
        options={taskOptions}
        status={transferStatus}
        travelSupportId={travelSupportId}
      />
      <ProcessStatusForm
        fieldName="accommodationStatus"
        label="Konaklama Durumu"
        options={taskOptions}
        status={accommodationStatus}
        travelSupportId={travelSupportId}
      />
    </div>
  );
}
