// Keep codes as strings: leading zeroes are valid.
export function cleanPartyCode(value:string){return value.replace(/[^0-9]/g,"").slice(0,4);}
export function pastedPartyCode(value:string){
 const trimmed=value.trim();
 // Accept a four-digit code or digits separated by whitespace/hyphens.
 // Do not silently extract numbers from unrelated clipboard content.
 if(!/^[0-9](?:[\s-]*[0-9]){3}$/.test(trimmed))return null;
 return cleanPartyCode(trimmed);
}
export function readyPartyCode(value:string,pending:boolean){return !pending&&/^[0-9]{4}$/.test(value);}
