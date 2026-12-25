import React from "react";
import { Link } from "react-router-dom";
import useQueryState from "../../hooks/useQueryState";
import { teamParticipants } from "../../services/teamParticipation";
import { Heading, Empty, Avatar } from "../../components/UI";
import { Button } from "../../components/ui/button";

export default function MyTeams({ data, open }) {
  const [tabKey, setTabKey] = useQueryState("tab", "current");
  const tab = tabKey === "completed" ? "Completed Projects" : "Current teams";
  const setTab = (value) =>
    setTabKey(value === "Completed Projects" ? "completed" : "current");
  const teams = data.teams.filter((t) =>
    tab === "Completed Projects"
      ? t.status === "Completed"
      : t.status !== "Completed",
  );
  return (
    <>
      <Heading title="My Teams" />
      <div className="tabs">
        {["Current teams", "Completed Projects"].map((t) => (
          <button
            key={t}
            className={t === tab ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {teams.map((t) => (
        <section className="panel team-card" key={t.id}>
          <div className="section-heading">
            <div>
              <span className="eyebrow">{t.category}</span>
              <h2>{t.title}</h2>
            </div>
            <span className="state">{t.status}</span>
          </div>
          <div className="team-details">
            <div>
              <h3>Members & roles</h3>
              {teamParticipants(t, data.profile).map((member, index) => (
                <div className="list-row" key={index}>
                  <div>
                    <span className="member-list">
                      <Avatar
                        name={member.name
                          .split(" ")
                          .map((s) => s[0])
                          .join("")}
                        small
                      />
                      <strong>{member.name}</strong>
                    </span>
                    {t.status === "Completed" && (
                      <p>
                        {member.contribution || "Contribution not recorded"}
                      </p>
                    )}
                  </div>
                  <span>{member.role || "Role not recorded"}</span>
                </div>
              ))}
            </div>
            <div>
              <h3>
                {t.status === "Completed"
                  ? "Your contribution"
                  : "Latest activity"}
              </h3>
              <p>{t.status === "Completed" ? t.contribution : t.activity}</p>
              <span className="muted">{t.date}</span>
              {t.status !== "Completed" && (
                <Button
                   variant="secondary"
                  onClick={() => open("activity", t)}
                >
                  Add update
                </Button>
              )}
              {t.status !== "Completed" &&
                (!data.remote || t.ownerId === data.user.id) && (
                  <Button
                     variant="secondary"
                    onClick={() => open("complete", t)}
                  >
                    Record completed project
                  </Button>
                )}
            </div>
          </div>
        </section>
      ))}
      {!teams.length && (
        <Empty title="No teams here yet">
          <Link to="/projects" className="text-link">
            Explore Projects
          </Link>
        </Empty>
      )}
    </>
  );
}
