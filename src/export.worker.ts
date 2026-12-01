import wasmURL from 'manifold-3d/manifold.wasm?url';
import {exportProject} from './exporter';
self.onmessage=async({data})=>{
  try{
    const result=await exportProject(data.config,data.format,data.bed,data.thumbnail,wasmURL,(percent,label)=>postMessage({type:'progress',percent,label}));
    postMessage({type:'complete',...result},[result.buffer]);
  }catch(error){postMessage({type:'error',message:error instanceof Error?error.message:'Export failed. Try a smaller grid.'});}
};
