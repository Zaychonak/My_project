import React from 'react';

type Props={title:string;description:string;photo:string;alt?:string;children?:React.ReactNode};
export function SectionHero({title,description,photo,alt='',children}:Props){
  return <div className="section-hero">
    <div className="section-hero-copy"><h1>{title}</h1><p>{description}</p>{children}</div>
    <img className="section-hero-photo" src={photo} alt={alt} fetchPriority="high"/>
  </div>;
}
