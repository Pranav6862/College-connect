/**
 * AppDialogs.jsx — every modal the shell can open, in one place.
 *
 * App.jsx used to build these inline, which forced the shell to know the shape of
 * each dialog. The shell now only holds `modal` state and renders this component.
 *
 * Dialogs render outside the inert application shell so they stay interactive
 * while the page behind them is blocked.
 */
import React from "react";
import Forms from "../Forms";
import TeamCompletion from "../TeamCompletion";

export default function AppDialogs({ modal, props, close }) {
  if (!modal) return null;

  if (modal.type === "complete") {
    return (
      <TeamCompletion
        team={modal.item}
        data={props.data}
        update={props.update}
        notify={props.notify}
        onClose={close}
      />
    );
  }

  return (
    <Forms
      key={modal.type + (modal.item?.id || "")}
      modal={modal}
      close={close}
      {...props}
    />
  );
}
