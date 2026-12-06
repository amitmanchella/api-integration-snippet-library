output "load_balancer_hostname" {
  value = aws_lb.service.dns_name
}
output "configuration_secret_arn" {
  value = aws_secretsmanager_secret.configuration.arn
}
output "container_repositories" {
  value = { for tier, repository in aws_ecr_repository.container : tier => repository.repository_url }
}
output "database_volume_id" {
  value = aws_ebs_volume.database.id
}
