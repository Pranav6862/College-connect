import React from "react";
import { Plus, Clock } from "lucide-react";
import useQueryState from "../../hooks/useQueryState";
import ConnectionRequests from "../../components/ConnectionRequests";
import { Heading, Empty, Avatar } from "../../components/UI";
import { Button } from "../../components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";

export default function SkillExchange({ data, open, update, notify }) {
  const [tab, setTab] = useQueryState("tab", "discover");
  const [q, setQ] = useQueryState("q", "");
  const [type, setType] = useQueryState("type", "All");
  const list = data.exchanges.filter(
    (x) =>
      (x.skill + " " + x.description).toLowerCase().includes(q.toLowerCase()) &&
      (type === "All" || x.type === type),
  );
  return (
    <>
      <Heading title="Skill Exchange">
        <Button  onClick={() => open("exchange")}>
          <Plus size={16} />
          Offer or request help
        </Button>
      </Heading>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="tabs">
          <TabsTrigger
            value="discover"
            className={tab === "discover" ? "active" : ""}
          >
            Discover exchanges
          </TabsTrigger>
          <TabsTrigger
            value="requests"
            className={tab === "requests" ? "active" : ""}
          >
            Connection requests{" "}
            <span className="count">{(data.connections || []).length}</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value={tab}>
      {tab === "requests" ? (
        <ConnectionRequests data={data} update={update} notify={notify} />
      ) : (
        <>
          <div className="filter-panel filter-row">
            <Input
              aria-label="Search skills"
              placeholder="Search a skill"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              aria-label="Exchange type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {["All", "Offering", "Requesting"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="people-grid grid grid-cols-2 gap-5">
            {list.map((x) => (
              <article className="panel exchange-card" key={x.id}>
                <span
                  className={`state ${x.type === "Requesting" ? "amber" : ""}`}
                >
                  {x.type} help
                </span>
                <h2>{x.skill}</h2>
                <p>{x.description}</p>
                <div className="member-list">
                  <Avatar name={x.initials} small />
                  <strong>{x.name}</strong>
                </div>
                <p className="muted">
                  <Clock size={14} />
                  {x.availability}
                </p>
                <Button
                   variant="secondary" className="w-full"
                  disabled={
                    x.ownerId !== "self" &&
                    (data.connections || []).some(
                      (c) =>
                        c.exchangeId === x.id &&
                        ["Pending", "Accepted"].includes(c.status),
                    )
                  }
                  onClick={() =>
                    open(x.ownerId === "self" ? "exchange" : "connect", x)
                  }
                >
                  {x.ownerId === "self"
                    ? "Edit exchange"
                    : (data.connections || []).some(
                          (c) =>
                            c.exchangeId === x.id &&
                            ["Pending", "Accepted"].includes(c.status),
                        )
                      ? data.remote
                        ? "Request active"
                        : "Request saved"
                      : "Connect"}
                </Button>
              </article>
            ))}
          </div>
          {!list.length && <Empty title="No matching exchanges" />}
        </>
      )}
        </TabsContent>
      </Tabs>
    </>
  );
}

