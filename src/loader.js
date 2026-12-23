'use strict';

const files = RESORT_FILES;
let pending;

function requestScene(slug, original=false) {
  if (pending?.slug===slug) return pending.result;
  pending?.controller.abort();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  const [url,integrity]=files[slug];
  const options={signal:controller.signal,priority:'high'};
  const backup=()=>fetch(`maps/${slug}.json`,{...options,integrity});
  const primary=()=>fetch(url,options).then(response=>
    response.status===404 || response.status>=500 ? backup() : response);
  const result=(original?backup():primary())
    .then(response=>response.ok?response.json():null)
    .catch(()=>null).finally(()=>clearTimeout(timer));
  pending={slug,controller,result};
  return result;
}

const initial=location.hash.slice(1);
requestScene(Object.hasOwn(files,initial)?initial:'wanlong');
