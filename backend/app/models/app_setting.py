from tortoise import fields, models


class AppSetting(models.Model):
    key = fields.CharField(max_length=100, pk=True)
    value = fields.JSONField()
    updated_at = fields.DatetimeField(auto_now=True)

    class Meta:
        table = "app_settings"
