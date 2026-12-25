import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, GraduationCap } from "lucide-react";
import { projects } from "../../data/mock";
import CollaborationVisual from "../../components/experience/CollaborationVisual";
import { ProjectCard } from "../../components/UI";
import { Button } from "../../components/ui/button";

export default function LandingPage() {
  return (
    <div className="landing">
      <nav>
        <Link to="/" className="brand">
          <span className="brand-mark">
            <GraduationCap />
          </span>
          college<span>connect</span>
        </Link>
        <div>
          <Link to="/projects">Explore Projects</Link>
          <Button asChild><Link to="/">
            Enter workspace <ArrowRight size={16} />
          </Link></Button>
        </div>
      </nav>
      <section className="landing-hero premium-landing-hero">
        <div className="landing-hero-copy">
          <span className="eyebrow">YOUR CAMPUS. YOUR COLLABORATORS.</span>
          <h1>
            Good projects start
            <br />
            with the right people.
          </h1>
          <p>Find academic projects, build a team, and share what you make.</p>
          <div className="button-row">
            <Button asChild><Link to="/profile">
              Get started <ArrowRight size={16} />
            </Link></Button>
            <Button asChild variant="secondary"><Link to="/projects">
              Explore Projects
            </Link></Button>
          </div>
        </div>
        <CollaborationVisual />
      </section>
      <div className="section-heading">
        <h2>Open on campus</h2>
        <Link to="/projects">
          All projects <ArrowRight size={16} />
        </Link>
      </div>
      <div className="explore-grid">
        {projects.slice(0, 3).map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
      <div className="landing-steps">
        {[
          [
            "01",
            "Find your project",
            "Explore opportunities by skill, topic, or interest.",
          ],
          [
            "02",
            "Build your team",
            "Apply for a role or invite complementary teammates.",
          ],
          [
            "03",
            "Share your work",
            "Keep a record of what you built and contributed.",
          ],
        ].map(([n, t, d]) => (
          <div key={n}>
            <span>{n}</span>
            <h2>{t}</h2>
            <p>{d}</p>
          </div>
        ))}
      </div>
      <section className="panel">
        <span className="eyebrow">STUDENT SHOWCASE</span>
        <h2>A more accessible campus map</h2>
        <p>A keyboard-friendly campus map built with React and CSS.</p>
        <Link className="text-link" to="/portfolio">
          Explore student work <ArrowRight size={16} />
        </Link>
      </section>
      <footer className="page-footer">
        College Connect <span>Frontend prototype · No sign-up required</span>
      </footer>
    </div>
  );
}
