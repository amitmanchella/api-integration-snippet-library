data "aws_availability_zones" "available" {
  state = "available"
}
data "aws_caller_identity" "current" {}
data "aws_ami" "linux" {
  most_recent = true
  owners      = ["amazon"]
  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-x86_64"]
  }
}
locals {
  zones = slice(data.aws_availability_zones.available.names, 0, 2)
  tiers = { web = 80, api = 3000 }
}
resource "aws_vpc" "service" {
  cidr_block           = "10.42.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
}
resource "aws_subnet" "public" {
  count             = 2
  vpc_id            = aws_vpc.service.id
  cidr_block        = cidrsubnet(aws_vpc.service.cidr_block, 8, count.index)
  availability_zone = local.zones[count.index]
}
resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.service.id
  cidr_block        = cidrsubnet(aws_vpc.service.cidr_block, 8, count.index + 10)
  availability_zone = local.zones[count.index]
}
resource "aws_internet_gateway" "service" {
  vpc_id = aws_vpc.service.id
}
resource "aws_eip" "nat" {
  count  = 2
  domain = "vpc"
}
resource "aws_nat_gateway" "service" {
  count         = 2
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id
  depends_on    = [aws_internet_gateway.service]
}
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.service.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.service.id
  }
}
resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}
resource "aws_route_table" "private" {
  count  = 2
  vpc_id = aws_vpc.service.id
  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.service[count.index].id
  }
}
resource "aws_route_table_association" "private" {
  count          = 2
  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private[count.index].id
}
resource "aws_security_group" "load_balancer" {
  name   = "snippet-library-edge"
  vpc_id = aws_vpc.service.id
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = [aws_vpc.service.cidr_block]
  }
}
resource "aws_security_group" "container" {
  for_each = local.tiers
  name     = "snippet-library-${each.key}"
  vpc_id   = aws_vpc.service.id
  ingress {
    from_port       = each.value
    to_port         = each.value
    protocol        = "tcp"
    security_groups = [aws_security_group.load_balancer.id]
  }
  egress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_lb" "service" {
  name               = "snippet-library"
  internal           = false
  load_balancer_type = "application"
  subnets            = aws_subnet.public[*].id
  security_groups    = [aws_security_group.load_balancer.id]
}
resource "aws_lb_target_group" "container" {
  for_each = local.tiers
  name     = "snippet-library-${each.key}"
  port     = each.value
  protocol = "HTTP"
  vpc_id   = aws_vpc.service.id
  health_check {
    path = each.key == "api" ? "/api/health" : "/"
  }
}
resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.service.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}
resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.service.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.certificate_arn
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.container["web"].arn
  }
}
resource "aws_lb_listener_rule" "api" {
  listener_arn = aws_lb_listener.https.arn
  priority     = 10
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.container["api"].arn
  }
  condition {
    path_pattern {
      values = ["/api/*"]
    }
  }
}
resource "aws_ecr_repository" "container" {
  for_each             = local.tiers
  name                 = "snippet-library-${each.key}"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration {
    scan_on_push = true
  }
}
resource "aws_secretsmanager_secret" "configuration" {
  name                    = "snippet-library/production/configuration"
  recovery_window_in_days = 30
}
resource "aws_cloudwatch_log_group" "container" {
  for_each          = local.tiers
  name              = "/snippet-library/${each.key}"
  retention_in_days = 30
}
resource "aws_iam_role" "container" {
  for_each = local.tiers
  name     = "snippet-library-${each.key}"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole", Effect = "Allow", Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
}
resource "aws_iam_role_policy_attachment" "ssm" {
  for_each   = local.tiers
  role       = aws_iam_role.container[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}
resource "aws_iam_role_policy" "container" {
  for_each = local.tiers
  role     = aws_iam_role.container[each.key].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat([
      { Effect = "Allow", Action = ["ecr:GetAuthorizationToken"], Resource = "*" },
      { Effect = "Allow", Action = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"], Resource = aws_ecr_repository.container[each.key].arn },
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.container[each.key].arn}:*" }
    ], each.key == "api" ? [{ Effect = "Allow", Action = ["secretsmanager:GetSecretValue"], Resource = aws_secretsmanager_secret.configuration.arn }] : [])
  })
}
resource "aws_iam_instance_profile" "container" {
  for_each = local.tiers
  name     = "snippet-library-${each.key}"
  role     = aws_iam_role.container[each.key].name
}
resource "aws_ebs_volume" "database" {
  availability_zone = local.zones[0]
  size              = var.database_size_gb
  type              = "gp3"
  encrypted         = true
  lifecycle {
    prevent_destroy = true
  }
  tags = { Name = "snippet-library-database" }
}
resource "aws_instance" "container" {
  for_each                    = local.tiers
  ami                         = data.aws_ami.linux.id
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.private[each.key == "api" ? 0 : 1].id
  vpc_security_group_ids      = [aws_security_group.container[each.key].id]
  associate_public_ip_address = false
  iam_instance_profile        = aws_iam_instance_profile.container[each.key].name
  user_data_replace_on_change = true
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }
  root_block_device {
    volume_size = 16
    encrypted   = true
  }
  user_data = templatefile("${path.module}/container.sh.tftpl", {
    tier        = each.key
    port        = each.value
    region      = var.region
    registry    = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com"
    image       = "${aws_ecr_repository.container[each.key].repository_url}:${var.image_tag}"
    secret_arn  = aws_secretsmanager_secret.configuration.arn
    log_group   = aws_cloudwatch_log_group.container[each.key].name
    database_id = replace(aws_ebs_volume.database.id, "-", "")
  })
  depends_on = [aws_route_table_association.private, aws_iam_role_policy.container]
  tags       = { Name = "snippet-library-${each.key}" }
}
resource "aws_volume_attachment" "database" {
  device_name = "/dev/sdf"
  volume_id   = aws_ebs_volume.database.id
  instance_id = aws_instance.container["api"].id
}
resource "aws_lb_target_group_attachment" "container" {
  for_each         = local.tiers
  target_group_arn = aws_lb_target_group.container[each.key].arn
  target_id        = aws_instance.container[each.key].id
  port             = each.value
}
resource "aws_iam_role" "backups" {
  name = "snippet-library-backups"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "backup.amazonaws.com" } }]
  })
}
resource "aws_iam_role_policy_attachment" "backups" {
  role       = aws_iam_role.backups.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup"
}
resource "aws_backup_vault" "database" {
  name = "snippet-library-database"
}
resource "aws_backup_plan" "database" {
  name = "snippet-library-database"
  rule {
    rule_name         = "daily"
    target_vault_name = aws_backup_vault.database.name
    schedule          = "cron(0 3 * * ? *)"
    lifecycle {
      delete_after = 30
    }
  }
}
resource "aws_backup_selection" "database" {
  name         = "snippet-library-database"
  plan_id      = aws_backup_plan.database.id
  iam_role_arn = aws_iam_role.backups.arn
  resources    = [aws_ebs_volume.database.arn]
}
