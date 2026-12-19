function createCollection(cases) {
  const storageKey='paleochannels.selection.v1';
  const index=new Map(cases.map(item=>[item.id,item]));
  const ids=new Set();
  try {
    const stored=JSON.parse(localStorage.getItem(storageKey));
    if(Array.isArray(stored)) {
      for(const id of stored) if(index.has(id)) ids.add(id);
    }
  } catch {
    // The in-memory selection is available when the browser blocks file storage.
  }

  function persist() {
    try {
      localStorage.setItem(storageKey,JSON.stringify([...ids]));
      return true;
    } catch {
      return false;
    }
  }
  return {
    get size() {return ids.size;},
    has:id=>ids.has(id),
    items:()=>cases.filter(item=>ids.has(item.id)),
    toggle(id) {
      if(!index.has(id)) return false;
      if(!ids.delete(id)) ids.add(id);
      return persist();
    },
    merge(payload) {
      if(payload?.format!=='paleochannels-selection'||payload.version!==1||!Array.isArray(payload.ids)) {
        throw new TypeError('Unknown selection format');
      }
      const incoming=new Set(payload.ids);
      const before=ids.size;
      let unknown=0;
      for(const id of incoming) {
        if(index.has(id)) ids.add(id);
        else unknown++;
      }
      return {added:ids.size-before,unknown,stored:persist()};
    },
    export() {
      const items=cases.filter(item=>ids.has(item.id));
      return {format:'paleochannels-selection',version:1,ids:items.map(item=>item.id),cases:items};
    }
  };
}
