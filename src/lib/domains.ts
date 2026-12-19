import type { Domain } from './building.ts';

export const DOMAINS: Record<
  Domain,
  { name: string; path: string; title: string; lead: string; body: string }
> = {
  devops: {
    name: 'DevOps',
    path: 'devops/',
    title: 'DevOps that can be rebuilt from scratch',
    lead: 'Containers, pipelines and servers, written down as code so a machine can be thrown away and brought back.',
    body: 'I package services with Docker, ship them through Jenkins and GitHub Actions, put Nginx in front, and watch them with Prometheus and Grafana. Several of these projects exist so other people can copy the setup.',
  },
  cloud: {
    name: 'Cloud',
    path: 'cloud/',
    title: 'Cloud, from the first bucket to the data pipeline',
    lead: 'Managed databases, storage and serverless data work on AWS, and hands-on training across Google Cloud.',
    body: 'I connect apps to Amazon RDS and MongoDB Atlas, move and clean data with AWS Glue and S3, and write the steps down so someone new to the cloud can follow them.',
  },
  ai: {
    name: 'AI',
    path: 'ai/',
    title: 'AI that listens, sees and answers back',
    lead: 'Live voice agents, computer vision on small devices, and assistants that answer from your own documents.',
    body: 'I build with the Gemini Live API, retrieval over vector search, agent frameworks such as CrewAI, and vision models that run on a webcam, a Raspberry Pi or a drone.',
  },
};
