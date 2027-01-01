#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#define LX 768
#define LZ 192
#define NX (LX*2)
#define NZ (LZ*2)
#define DX .5f
#define G 9.81f
#define DROP 16.0f
#define AT(i,j) ((j)*NX+(i))
static float b[NX*NZ],h[NX*NZ],hu[NX*NZ],hv[NX*NZ],dh[NX*NZ],du[NX*NZ],dv[NX*NZ];
static const float TAU=6.2831853f;
static float centre(float x){float t=TAU*x/LX;return 96+30*sinf(t)+11*sinf(2*t+1.1f)+5*sinf(5*t+.4f);}
static float ss(float x,float a,float c){float t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
static float gap(float d){return d-LX*roundf(d/LX);}
/* rapids: middle, length, drop, narrowing */
static const float R[6][4]={{75,90,2.8f,.36f},{215,110,3.7f,.44f},{330,55,1.8f,.25f},{440,9,1.7f,.28f},{565,130,4.2f,.46f},{700,65,1.8f,.28f}};
static unsigned seed=7;static float rnd(){seed=seed*1664525u+1013904223u;return (seed>>8)/16777216.f;}
static float lump(float x,float z){return sinf(x*.9f+1.3f*sinf(z*.7f))*sinf(z*1.1f+1.7f*sinf(x*.5f));}
static void bed(){
  for(int q=0;q<NX;q++){float i=(q+.5f)*DX;float fall=0,narrow=0;for(int k=0;k<6;k++){fall+=R[k][2]*ss(i,R[k][0]-R[k][1]/2,R[k][0]+R[k][1]/2);narrow+=R[k][3]*expf(-powf(gap(i-R[k][0])/(R[k][1]*.6f),2));}
    float c=centre(i),sl=centre(i+.5f)-centre(i-.5f),w=(13+2.5f*sinf(TAU*3*i/LX+2))*(1-narrow),pool=1.9f*(1-narrow/.45f);
    for(int j=0;j<NZ;j++){float a=fabsf((j+.5f)*DX-c)/sqrtf(1+sl*sl),y=-fall-(pool>0?pool:0)*(1-ss(a,0,w));y+=a>w?(a-w)*.55f+ss(a,w+2,w+9)*9:.9f*powf(a/w,4);y+=.16f*lump(i,j*DX)*(.4f+2*narrow);b[AT(q,j)]=y;}}
  for(int k=0;k<6;k++){int n=k==3?3:4+R[k][1]/4;for(int q=0;q<n;q++){float x=R[k][0]+(rnd()-.45f)*R[k][1]*1.25f,z=centre(x)+(rnd()*2-1)*10,r=1.3f+2.2f*rnd()*rnd(),t=.9f+1.3f*rnd();
    printf("%.2f %.2f %.2f %.2f\n",x,z,r,t);
    for(int j=0;j<NZ;j++)for(int i=0;i<NX;i++){float d=hypotf(gap((i+.5f)*DX-x),(j+.5f)*DX-z)/r;if(d<1.6f){float y=t*(1-powf(d/1.6f,3));b[AT(i,j)]+=y;}}}}
}
static inline void flux(float hl,float ul,float vl,float hr,float ur,float vr,float*f){
  float cl=sqrtf(G*hl),cr=sqrtf(G*hr),sl=fminf(ul-cl,ur-cr),sr=fmaxf(ul+cl,ur+cr);sl=fminf(sl,0);sr=fmaxf(sr,0);
  if(sr-sl<1e-6f){f[0]=f[1]=f[2]=0;return;}
  float a=hl*ul,c=hr*ur,w=1/(sr-sl);
  f[0]=(sr*a-sl*c+sl*sr*(hr-hl))*w;f[1]=(sr*(a*ul+.5f*G*hl*hl)-sl*(c*ur+.5f*G*hr*hr)+sl*sr*(c-a))*w;f[2]=f[0]>0?f[0]*vl:f[0]*vr;}
int main(int n,char**v){float Q=atof(v[1]),T=atof(v[2]),ROUGH=n>4?atof(v[4]):.0011f;bed();
  for(int o=0;o<NX*NZ;o++){float i=(o%NX+.5f)*DX,f=0;for(int k=0;k<6;k++)f+=R[k][2]*ss(i,R[k][0]-R[k][1]/2,R[k][0]+R[k][1]/2);h[o]=fmaxf(0,-f+.9f-b[o]);}
  float t=0;int step=0;double q=0;
  while(t<T){float m=1;
#pragma omp parallel for reduction(max:m)
    for(int o=0;o<NX*NZ;o++)if(h[o]>.01f){float s=fmaxf(fabsf(hu[o]),fabsf(hv[o]))/h[o]+sqrtf(G*h[o]);if(s>m)m=s;}
    float dt=.4f*DX/m;
    for(int o=0;o<NX*NZ;o++)dh[o]=du[o]=dv[o]=0;
    for(int j=0;j<NZ;j++)for(int i=0;i<NX;i++){int a=AT(i,j);
      for(int d=0;d<2;d++){if(d&&j==NZ-1)continue;int e=d?AT(i,j+1):AT((i+1)%NX,j);if(h[a]<1e-3f&&h[e]<1e-3f)continue;
        float be=b[e]-(!d&&i==NX-1?DROP:0),z=fmaxf(b[a],be),hl=fmaxf(0,h[a]+b[a]-z),hr=fmaxf(0,h[e]+be-z),f[3],ia=h[a]>1e-3f?1/h[a]:0,ie=h[e]>1e-3f?1/h[e]:0;
        if(d)flux(hl,hv[a]*ia,hu[a]*ia,hr,hv[e]*ie,hu[e]*ie,f);else flux(hl,hu[a]*ia,hv[a]*ia,hr,hu[e]*ie,hv[e]*ie,f);
        dh[a]-=f[0];dh[e]+=f[0];float*n1=d?dv:du,*n2=d?du:dv;n1[a]-=f[1]+.5f*G*(h[a]*h[a]-hl*hl);n1[e]+=f[1]+.5f*G*(h[e]*h[e]-hr*hr);n2[a]-=f[2];n2[e]+=f[2];}}
    for(int o=0;o<NX*NZ;o++){h[o]=fmaxf(0,h[o]+dt/DX*dh[o]);if(h[o]<1e-3f){hu[o]=hv[o]=0;continue;}hu[o]+=dt/DX*du[o];hv[o]+=dt/DX*dv[o];float s=hypotf(hu[o],hv[o])/h[o],k=1/(1+dt*G*ROUGH*s/powf(h[o],4.f/3));hu[o]*=k;hv[o]*=k;}
    if(step%100==0){q=0;for(int o=0;o<NX*NZ;o++)q+=hu[o]*DX;q/=NX;float s=1+(t<T*.75f?.02f:.002f)*fmaxf(-1,fminf(1,3*(Q-q)/Q));for(int o=0;o<NX*NZ;o++)if(h[o]>.05f){h[o]*=s;hu[o]*=s;hv[o]*=s;}}
    t+=dt;step++;}
  float fast=0,froude=0;int wet=0,sup=0;for(int o=0;o<NX*NZ;o++)if(h[o]>.15f){float s=hypotf(hu[o],hv[o])/h[o],F=s/sqrtf(G*h[o]);wet++;sup+=F>1;fast=fmaxf(fast,s);froude=fmaxf(froude,F);}
  fprintf(stderr,"Q %.1f steps %d mean width %.1f fastest %.1f m/s froude %.1f shooting %.0f%%\n",q,step,wet*DX/NX,fast,froude,100.f*sup/wet);
  FILE*o=fopen(v[3],"wb");fwrite(b,4,NX*NZ,o);fwrite(h,4,NX*NZ,o);fwrite(hu,4,NX*NZ,o);fwrite(hv,4,NX*NZ,o);fclose(o);
  for(int i=0;i<NX;i+=96){int j=centre(i*DX)/DX;int a=AT(i,j);fprintf(stderr,"x%d/2 surf %.2f deep %.2f v %.1f\n",i,b[a]+h[a],h[a],h[a]>.01?hu[a]/h[a]:0);}
}
