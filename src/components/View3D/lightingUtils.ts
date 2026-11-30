/** Approximate black-body light color for a user-selected temperature (Kelvin). */
export function lightTemperatureToHex(kelvin:number):string {
  const temperature=Math.max(1000,Math.min(10000,kelvin))/100;
  let red:number;let green:number;let blue:number;
  if(temperature<=66){
    red=255;
    green=99.4708025861*Math.log(temperature)-161.1195681661;
    blue=temperature<=19?0:138.5177312231*Math.log(temperature-10)-305.0447927307;
  }else{
    red=329.698727446*Math.pow(temperature-60,-0.1332047592);
    green=288.1221695283*Math.pow(temperature-60,-0.0755148492);
    blue=255;
  }
  const channel=(value:number)=>Math.max(0,Math.min(255,Math.round(value))).toString(16).padStart(2,'0');
  return `#${channel(red)}${channel(green)}${channel(blue)}`;
}
