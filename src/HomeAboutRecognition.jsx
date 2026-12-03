import React from 'react';
import partnerPrestige from '../assets/about/partner-prestige.png';
import partnerGodrej from '../assets/about/partner-godrej.png';
import partnerCandeur from '../assets/about/partner-candeur.png';
import partnerAuro from '../assets/about/partner-auro.png';
import ramkyLogo from '../assets/about/project-sold-ramky.svg';
import jayabheriLogo from '../assets/about/project-sold-jayabheri.png';
import team4Logo from '../assets/about/project-sold-team4.png';
import vertexLogo from '../assets/about/project-sold-vertex.png';
import rajapushpaLogo from '../assets/about/project-sold-rajapushpa.svg';
import aparnaLogo from '../assets/about/project-sold-aparna.svg';

const companies = [
  { name: 'Prestige Estates Projects Limited', logo: partnerPrestige, className: 'prestige' },
  { name: 'Ramky One Group', logo: ramkyLogo, className: 'ramky' },
  { name: 'Godrej Properties', logo: partnerGodrej, className: 'godrej' },
  { name: 'Candeur Group', logo: partnerCandeur, className: 'candeur' },
  { name: 'Jayabheri Group', logo: jayabheriLogo, className: 'jayabheri' },
  { name: 'Team4 Life Spaces', logo: team4Logo, className: 'team4' },
  { name: 'Vertex Homes', logo: vertexLogo, className: 'vertex' },
  { name: 'Rajapushpa Properties', logo: rajapushpaLogo, className: 'rajapushpa' },
  { name: 'Aparna Constructions', logo: aparnaLogo, className: 'aparna' },
  { name: 'Auro Realty', logo: partnerAuro, className: 'auro' },
];

function LogoSet({ duplicate = false }) {
  return <div className="project-sold-set" aria-hidden={duplicate || undefined}>
    {companies.map(company => <div className={`project-sold-item ${company.className}`} key={company.name}>
      <img src={company.logo} alt="" />
      <span>{company.name}</span>
    </div>)}
  </div>;
}

export default function HomeAboutRecognition() {
  return <section className="home-about-recognition" aria-label="Projects successfully sold">
    <div className="home-about-recognition-head">
      <h3>Our Sales Portfolio</h3>
      <p>Helping Families Find Their Dream Homes across leading Projects.</p>
    </div>
    <div className="project-sold-marquee" aria-label={companies.map(company => company.name).join(', ')}>
      <div className="project-sold-track">
        <LogoSet />
        <LogoSet duplicate />
        <LogoSet duplicate />
      </div>
    </div>
  </section>;
}
