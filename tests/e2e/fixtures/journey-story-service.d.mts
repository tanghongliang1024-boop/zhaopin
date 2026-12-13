import type {Page} from '@playwright/test';
import type {Client} from 'pg';
export function storyService():Promise<{
  origin:string;
  url:string;
  clock:{at:number|null};
  db:Pick<Client,'query'>;
  install(page:Page,revision:()=>number):Promise<void>;
  close():Promise<void>;
}>;
