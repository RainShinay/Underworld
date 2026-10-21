import yaml from 'yaml'

export function parseYaml<T = unknown>(content: string): T {
  const result = yaml.parse(content, { merge: true }) || {}
  return result as T
}

export function stringifyYaml(data: unknown): string {
  return yaml.stringify(data)
}