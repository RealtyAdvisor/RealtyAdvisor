import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';

const INR = String.fromCharCode(8377);
const adminPropertiesPath=()=>{const token=location.pathname.match(/^\/office\/([^/]+)\//)?.[1];return token?`/office/${token}/properties.html`:'/properties.html';};
const fallbackImage = 'photo-1600607687939-ce8a6c25118c';
const imageSrc = id => id?.startsWith('data:image') || id?.startsWith('http') ? id : `https://images.unsplash.com/${id || fallbackImage}?auto=format&fit=crop&w=700&q=82`;
const makeImage = file => new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error('Unable to read that image.'));
  reader.onload=()=>{
    const image=new Image();
    image.onerror=()=>reject(new Error('Please choose a valid image.'));
    image.onload=()=>{
      const canvas=document.createElement('canvas');canvas.width=800;canvas.height=600;
      const context=canvas.getContext('2d');context.fillStyle='#f0f2ee';context.fillRect(0,0,800,600);
      const scale=Math.min(800/image.width,600/image.height);const width=Math.round(image.width*scale);const height=Math.round(image.height*scale);
      context.drawImage(image,Math.round((800-width)/2),Math.round((600-height)/2),width,height);
      resolve(canvas.toDataURL('image/jpeg',.48));
    };
    image.src=typeof file==='string'?file:reader.result;
  };
  if(typeof file==='string')reader.onload();else reader.readAsDataURL(file);
});

function Field({label,children,wide=false,required=false}){return <label className={`admin-field ${wide?'wide':''}`}><span>{label}{required&&<i> *</i>}</span>{children}</label>;}
function PageTitle({eyebrow,title,description}){return <div className="page-title"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div></div>;}
function Choices({label,name,value,options,onChange}){const labels={buy:"For sale",rent:"For rent",lease:"For lease",residential:"Residential",commercial:"Commercial",land:"Land & plots"};return <Field label={label}><select name={name} value={value} onChange={onChange}>{options.map(option=><option key={option} value={option}>{labels[option]||option}</option>)}</select></Field>;}

function PhotoSections({form,change,mainFile,setMainFile,mainPreview,moreFiles,setMoreFiles,oldGallery,setOldGallery}){
  return <section className="image-manager">
    <div className="image-section-heading"><span className="step-number">02</span><div><h2>Property photos</h2><p>Photos use a consistent 4:3 frame and show the full image without cropping.</p></div></div>
    <div className="image-manager-grid">
      <div className="image-upload-card main-upload"><div className="upload-copy"><span className="eyebrow">COVER PHOTO</span><h3>Main image</h3><p>This is the first image people see on the listing card. Choose one photo.</p><label className="upload-button">Choose main image<input type="file" accept="image/*" onChange={e=>setMainFile(e.target.files?.[0]||null)}/></label>{mainFile&&<small className="file-note">Selected: {mainFile.name}</small>}</div><div className="main-image-preview"><img src={imageSrc(mainPreview||form.image||fallbackImage)} alt="Main property preview"/></div></div>
      <div className="image-upload-card additional-upload"><div className="upload-copy"><span className="eyebrow">PROPERTY GALLERY</span><h3>Additional photos</h3><p>Add up to 15 additional photos. The cover image is separate.</p><label className="upload-button">Choose additional photos<input type="file" accept="image/*" multiple disabled={oldGallery.length+moreFiles.length>=15} onChange={e=>{const files=Array.from(e.target.files||[]);const slots=Math.max(0,15-oldGallery.length-moreFiles.length);setMoreFiles(current=>[...current,...files.slice(0,slots)]);e.target.value=""}}/></label><small className="file-note">{oldGallery.length+moreFiles.length} / 15 additional photos selected</small></div>
      {(oldGallery.length>0||moreFiles.length>0)&&<div className="gallery-preview-list">{oldGallery.map((src,i)=><div className="gallery-preview" key={`${src}-${i}`}><img src={imageSrc(src)} alt={`Saved property photo ${i+1}`}/><button type="button" onClick={()=>setOldGallery(oldGallery.filter((_,n)=>n!==i))} aria-label={`Remove saved photo ${i+1}`}><X size={14}/></button></div>)}{moreFiles.map((file,i)=><div className="gallery-file" key={`${file.name}-${file.size}-${i}`}><Check size={14}/><span>{file.name}</span></div>)}</div>}</div>
    </div>
  </section>;
}

export default function AddProperty({data,toast}){
  const editing=new URLSearchParams(location.search).get('edit');
  const existing=data.properties.find(p=>p.id===editing);
  const defaults={name:'',location:'',city:'Hyderabad',subLocality:'',society:'',houseNo:'',deal:'buy',category:'residential',type:'Apartment',price:'',beds:2,baths:1,balconies:0,superBuiltUpArea:'',superBuiltUpUnit:'sq.ft.',otherRooms:'',furnishing:'',coveredParking:0,openParking:0,totalFloors:'',floor:'',facing:'',availability:'Ready to move',duplex:false,videoUrl:'',tag:'',description:'',features:'',ownership:'',openSides:'',overlooking:'',powerBackup:'',facingFeatures:'',flooring:'',roadWidth:'',locationAdvantages:'',negotiable:false,inclusivePrice:false,image:''};
  const [form,setForm]=useState(()=>existing?{...defaults,...existing,superBuiltUpArea:existing.superBuiltUpArea||String(existing.areaSqft||'').replace(/[^0-9,.]/g,''),superBuiltUpUnit:existing.superBuiltUpUnit||(String(existing.areaSqft||'').includes('yd')?'sq.yd.':'sq.ft.'),features:(existing.features||[]).join(', ')}:defaults);
  const [mainFile,setMainFile]=useState(null),[mainPreview,setMainPreview]=useState('');
  const [moreFiles,setMoreFiles]=useState([]),[oldGallery,setOldGallery]=useState(()=>((existing?.gallery||[]).filter(x=>x&&x!==existing?.image)));
  const [saving,setSaving]=useState(false);
  useEffect(()=>{if(existing&&form.id!==existing.id){setForm({...defaults,...existing,superBuiltUpArea:existing.superBuiltUpArea||String(existing.areaSqft||'').replace(/[^0-9,.]/g,''),superBuiltUpUnit:existing.superBuiltUpUnit||(String(existing.areaSqft||'').includes('yd')?'sq.yd.':'sq.ft.'),features:(existing.features||[]).join(', ')});setOldGallery((existing.gallery||[]).filter(image=>image&&image!==existing.image));}},[existing?.id]);
  const change=e=>setForm(current=>({...current,[e.target.name]:e.target.value}));
  const toggle=e=>setForm(current=>({...current,[e.target.name]:e.target.checked}));
  const areaFactor=unit=>unit==='sq.yd.'?9:unit==='sq.m.'?10.7639:1;
  const areaSqft=Number(String(form.superBuiltUpArea||'').replace(/,/g,''))*areaFactor(form.superBuiltUpUnit);
  const isMonthly=form.deal==='rent'||form.deal==='lease';
  const pricePerSqft=!isMonthly&&Number(form.price)&&areaSqft?Math.round(Number(form.price)/areaSqft):0;
  const selectMain=file=>{setMainFile(file);if(!file){setMainPreview('');return;}const reader=new FileReader();reader.onload=()=>setMainPreview(String(reader.result));reader.readAsDataURL(file);};
  const submit=async e=>{
    e.preventDefault();setSaving(true);
    try{
      const coverSource=mainFile?null:(form.image||existing?.image||fallbackImage);
      const image=mainFile?await makeImage(mainFile):coverSource?.startsWith('data:image')?await makeImage(coverSource):coverSource;
      const savedGallery=await Promise.all(oldGallery.slice(0,15).map(src=>src.startsWith('data:image')?makeImage(src):src));
      const newGallery=await Promise.all(moreFiles.slice(0,Math.max(0,15-savedGallery.length)).map(makeImage));
      const gallery=[...new Set([image,...savedGallery,...newGallery])];
      const price=Number(form.price);
      const item={...form,id:existing?.id||`ra-${Date.now()}`,createdAt:existing?.createdAt||new Date().toISOString(),area:[form.society,form.subLocality,form.location,form.city||'Hyderabad'].filter(Boolean).join(', '),location:form.location.trim(),deal:form.deal,category:form.category,type:form.type,price,priceLabel:'',beds:Number(form.beds||0),baths:Number(form.baths||0),balconies:Number(form.balconies||0),areaSqft:form.superBuiltUpArea?form.superBuiltUpArea+' '+form.superBuiltUpUnit:'',superBuiltUpArea:form.superBuiltUpArea,superBuiltUpUnit:form.superBuiltUpUnit,pricePerSqft,coveredParking:Number(form.coveredParking||0),openParking:Number(form.openParking||0),totalFloors:form.totalFloors,floor:form.floor,duplex:form.duplex,negotiable:form.negotiable,inclusivePrice:form.inclusivePrice,image,gallery,features:form.features.split(',').map(x=>x.trim()).filter(Boolean),tag:form.tag.trim()||'Verified listing',status:'Active'};
      const saved=await data.setProperties(existing?data.properties.map(x=>x.id===item.id?item:x):[item,...data.properties]);
      if(saved===false){toast('Could not reach the shared listing service. Please try again.');return;}
      toast(existing?'Changes saved':'Property published');location.href=adminPropertiesPath();
    }catch{toast('The photo could not be saved. Choose another image.');}
    finally{setSaving(false);}
  };
  return <><PageTitle eyebrow="A PLACE FOR EVERY GOOD STORY" title={existing?'Edit property':'Add a property'} description="Add clear, useful details so the right people can picture their next move."/>
    <form className="panel listing-form" onSubmit={submit}>
      <div className="form-section"><span className="step-number">01</span><div><h2>Property basics</h2><p>Listing type, property category and location.</p></div></div>
      <div className="admin-form-grid">
        <Choices label="I am looking to" name="deal" value={form.deal} options={["buy","rent","lease"]} onChange={change}/>
        <Choices label="Property category" name="category" value={form.category} options={["residential","commercial","land"]} onChange={change}/>
        <Field label="Property name" required><input name="name" value={form.name} onChange={change} placeholder="e.g. Prestige Beverly Hills" required/></Field>
        <Field label="Property type"><select name="type" value={form.type} onChange={change}><option>Apartment</option><option>Villa</option><option>Independent house</option><option>Builder Floor</option><option>Plot</option><option>Studio Apartment</option><option>Serviced Apartment</option><option>Farmhouse</option><option>Office</option><option>Retail space</option><option>Other</option></select></Field>
        <Field label="City"><input name="city" value={form.city} onChange={change} required/></Field>
        <Field label="Locality" required><input name="location" value={form.location} onChange={change} placeholder="e.g. Kokapet" required/></Field>
        <Field label="Sub-locality"><input name="subLocality" value={form.subLocality} onChange={change} placeholder="Optional"/></Field>
        <Field label="Apartment / society"><input name="society" value={form.society} onChange={change} placeholder="e.g. Prestige Beverly Hills"/></Field>
        <Field label="House number"><input name="houseNo" value={form.houseNo} onChange={change} placeholder="Optional"/></Field>
      </div>
      <PhotoSections form={form} change={change} mainFile={mainFile} setMainFile={selectMain} mainPreview={mainPreview} moreFiles={moreFiles} setMoreFiles={setMoreFiles} oldGallery={oldGallery} setOldGallery={setOldGallery}/>
      <div className="form-section extra-section"><span className="step-number">03</span><div><h2>Property details</h2><p>Room count, area, furnishing and availability.</p></div></div>
      <div className="admin-form-grid">
        <Choices label="Bedrooms" name="beds" value={String(form.beds)} options={["0","1","2","3","4","5","6","7","8"]} onChange={change}/><Choices label="Bathrooms" name="baths" value={String(form.baths)} options={["0","1","2","3","4","5","6","7","8"]} onChange={change}/><Choices label="Balconies" name="balconies" value={String(form.balconies)} options={["0","1","2","3","4","5"]} onChange={change}/><Field label="Super built-up area"><div className="area-control"><input name="superBuiltUpArea" inputMode="decimal" value={form.superBuiltUpArea} onChange={change} placeholder="e.g. 1,850"/><select name="superBuiltUpUnit" value={form.superBuiltUpUnit} onChange={change}><option>sq.ft.</option><option>sq.yd.</option><option>sq.m.</option></select></div></Field>
        <Field label="Other rooms"><input name="otherRooms" value={form.otherRooms} onChange={change} placeholder="Pooja, study, servant room"/></Field><Field label="Furnishing"><select name="furnishing" value={form.furnishing} onChange={change}><option value="">Select (optional)</option><option>Furnished</option><option>Semi-furnished</option><option>Un-furnished</option></select></Field>
        <Field label="Covered parking"><input name="coveredParking" type="number" min="0" value={form.coveredParking} onChange={change}/></Field><Field label="Open parking"><input name="openParking" type="number" min="0" value={form.openParking} onChange={change}/></Field><Field label="Total floors in building"><input name="totalFloors" type="number" min="0" value={form.totalFloors} onChange={change} placeholder="e.g. 36"/></Field><Field label="Property on floor"><input name="floor" value={form.floor} onChange={change} placeholder="e.g. 12"/></Field><Field label="Facing"><select name="facing" value={form.facing} onChange={change}><option value="">Select direction</option><option>North</option><option>South</option><option>East</option><option>West</option><option>North-East</option><option>North-West</option><option>South-East</option><option>South-West</option></select></Field><Field label="Availability"><select name="availability" value={form.availability} onChange={change}><option>Ready to move</option><option>Under construction</option></select></Field>
        <label className="check-field"><input name="duplex" type="checkbox" checked={Boolean(form.duplex)} onChange={toggle}/><span>This property is a duplex</span></label>
      </div>
      <div className="form-section extra-section"><span className="step-number">04</span><div><h2>Pricing and features</h2><p>Help people understand the value and character of the property.</p></div></div>
      <div className="admin-form-grid">
        <Field label={isMonthly?'Monthly price (₹)':'Property price (₹)'} required><input name="price" type="number" min="1" value={form.price} onChange={change} placeholder={isMonthly?'45000':'12500000'} required/></Field>{!isMonthly&&<Field label="Calculated price per sq.ft."><input value={pricePerSqft?`₹${pricePerSqft.toLocaleString('en-IN')} / sq.ft.`:''} placeholder="Enter the area to calculate" readOnly/></Field>}<Field label="Listing label"><input name="tag" value={form.tag||''} onChange={change} placeholder="e.g. Verified listing"/></Field>
        <label className="check-field"><input name="negotiable" type="checkbox" checked={Boolean(form.negotiable)} onChange={toggle}/><span>Price negotiable</span></label><label className="check-field"><input name="inclusivePrice" type="checkbox" checked={Boolean(form.inclusivePrice)} onChange={toggle}/><span>All-inclusive price</span></label>
        <Field label="Ownership"><select name="ownership" value={form.ownership||''} onChange={change}><option value="">Select</option><option>Freehold</option><option>Leasehold</option><option>Co-operative society</option><option>Power of Attorney</option></select></Field><Field label="Open sides"><input name="openSides" type="number" min="0" value={form.openSides||''} onChange={change} placeholder="Optional"/></Field><Field label="Overlooking"><input name="overlooking" value={form.overlooking||''} onChange={change} placeholder="Pool, park, main road"/></Field><Field label="Power backup"><select name="powerBackup" value={form.powerBackup||''} onChange={change}><option value="">Select</option><option>None</option><option>Partial</option><option>Full</option></select></Field><Field label="Property facing"><select name="facingFeatures" value={form.facingFeatures||''} onChange={change}><option value="">Select direction</option><option>North</option><option>South</option><option>East</option><option>West</option><option>North-East</option><option>North-West</option><option>South-East</option><option>South-West</option></select></Field><Field label="Flooring"><input name="flooring" value={form.flooring||''} onChange={change} placeholder="e.g. Vitrified"/></Field><Field label="Width of facing road"><input name="roadWidth" value={form.roadWidth||''} onChange={change} placeholder="Optional"/></Field><Field label="YouTube video link" wide><input name="videoUrl" type="url" value={form.videoUrl||''} onChange={change} placeholder="Optional video tour URL"/></Field><Field label="Features, separated with commas" wide><input name="features" value={form.features} onChange={change} placeholder="Pool, clubhouse, covered parking"/></Field><Field label="Location advantages" wide><input name="locationAdvantages" value={form.locationAdvantages||''} onChange={change} placeholder="Near metro, school, hospital"/></Field><Field label="What makes your property unique?" wide><textarea name="description" rows="4" value={form.description||''} onChange={change} placeholder="Share details about the property and neighbourhood"/></Field>
      </div>
      <div className="form-actions"><a href={adminPropertiesPath()} className="button button-light">Cancel</a><button className="button button-dark" type="submit" disabled={saving}>{saving?'Saving...':existing?'Save changes':'Publish property'} <ArrowRight size={16}/></button></div>
    </form></>;
}


